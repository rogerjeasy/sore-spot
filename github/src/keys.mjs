// @ts-check
/**
 * Jira work item keys, read as the Bitbucket companion reads them: "FERN-15" in a pull
 * request's title, or in its branch "fern/FERN-15-payouts". Upper case, as Jira writes them.
 */
const KEY = /\b([A-Z][A-Z0-9_]{0,9}-[1-9]\d*)\b/g;

/** The bridge reads at most this many keys from one request. */
export const MAX_KEYS = 10;

/**
 * Every key named in these texts, in order, each once.
 * @param {ReadonlyArray<string | undefined | null>} texts
 * @returns {string[]}
 */
export const keysIn = (texts) => [
  ...new Set(texts.flatMap((text) => (text ?? '').match(KEY) ?? [])),
];

/**
 * The work item a check is for: the first key of the title, as Jira reads it, else the branch.
 * @param {string | undefined} title
 * @param {string | undefined} branch
 * @returns {string | undefined}
 */
export const workItemKeyOf = (title, branch) => keysIn([title])[0] ?? keysIn([branch])[0];

/**
 * The `keys` input: "FERN-15, FERN-16", or one a line. Lower case is read as upper case.
 * @param {string} text
 * @returns {string[]}
 */
export const keysInput = (text) => keysIn([text.toUpperCase()]);
