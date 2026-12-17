// @ts-check
/**
 * The few GitHub calls the action makes, with the workflow's own token: a pull request's
 * files, its comments, and the pull requests a commit came from.
 */

const PER_PAGE = 100;
/** Who writes the comment with the workflow's own token. */
export const ACTIONS_BOT = 'github-actions[bot]';
/** GitHub lists at most 3,000 files of a pull request. */
const MAX_FILE_PAGES = 30;
export const MAX_LISTED_FILES = MAX_FILE_PAGES * PER_PAGE;
/** GitHub lists at most 250 commits of a pull request: three pages. */
const MAX_COMMIT_PAGES = 3;
const MAX_COMMENT_PAGES = 10;

/**
 * @param {object} options
 * @param {string} options.token
 * @param {string} [options.apiUrl]
 * @param {typeof fetch} [options.fetchImpl]
 */
export function gitHub({ token, apiUrl = 'https://api.github.com', fetchImpl = fetch }) {
  /**
   * @param {string} method
   * @param {string} path
   * @param {object} [body]
   * @returns {Promise<any>}
   */
  async function call(method, path, body) {
    const response = await fetchImpl(`${apiUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'sore-spot-action',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status} to ${method} ${path}.`);
    return response.status === 204 ? undefined : response.json();
  }

  /**
   * @param {string} path
   * @param {number} maxPages
   * @returns {Promise<any[]>}
   */
  async function pages(path, maxPages) {
    const all = [];
    for (let page = 1; page <= maxPages; page++) {
      const items = await call('GET', `${path}?per_page=${PER_PAGE}&page=${page}`);
      all.push(...items);
      if (items.length < PER_PAGE) break;
    }
    return all;
  }

  /** @type {Promise<string> | undefined} */
  let me;
  /**
   * The token's own login: a personal token can say who it is; the workflow's own token
   * cannot, and writes as github-actions[bot].
   * @returns {Promise<string>}
   */
  const whoAmI = () =>
    (me ??= call('GET', '/user').then(
      (user) => (typeof user?.login === 'string' && user.login ? user.login : ACTIONS_BOT),
      () => ACTIONS_BOT,
    ));

  return {
    /**
     * @param {string} repository
     * @param {number} number
     * @returns {Promise<import('./types').ChangedFile[]>}
     */
    listFiles: (repository, number) =>
      pages(`/repos/${repository}/pulls/${number}/files`, MAX_FILE_PAGES),

    /**
     * The action's own comment, found by its hidden marker. Only one this token wrote: anyone
     * can paste the marker into a comment of their own, and that comment is not the action's
     * to overwrite, nor a place to hide the check.
     * @param {string} repository
     * @param {number} number
     * @param {string} marker
     * @returns {Promise<{ id: number; body?: string } | undefined>}
     */
    async findComment(repository, number, marker) {
      const comments = await pages(
        `/repos/${repository}/issues/${number}/comments`,
        MAX_COMMENT_PAGES,
      );
      const login = await whoAmI();
      return comments.find(
        (comment) => comment.user?.login === login && String(comment.body ?? '').startsWith(marker),
      );
    },

    /**
     * @param {string} repository
     * @param {number} number
     * @param {string} body
     * @param {{ id: number } | undefined} existing
     */
    writeComment: (repository, number, body, existing) =>
      existing
        ? call('PATCH', `/repos/${repository}/issues/comments/${existing.id}`, { body })
        : call('POST', `/repos/${repository}/issues/${number}/comments`, { body }),

    /**
     * Deletes the action's own comment, and with it the comment's edit history.
     * @param {string} repository
     * @param {number} id
     */
    deleteComment: (repository, id) => call('DELETE', `/repos/${repository}/issues/comments/${id}`),

    /**
     * @param {string} repository
     * @param {string} sha
     * @returns {Promise<import('./types').PullRequest[]>}
     */
    pullsOfCommit: (repository, sha) => call('GET', `/repos/${repository}/commits/${sha}/pulls`),

    /**
     * The pull request's commits, oldest first: their authors and trailers say whether an agent made
     * it. GitHub lists at most 250.
     * @param {string} repository
     * @param {number} number
     * @returns {Promise<Array<import('./types').PullCommit>>}
     */
    pullCommits: (repository, number) =>
      pages(`/repos/${repository}/pulls/${number}/commits`, MAX_COMMIT_PAGES),
  };
}
