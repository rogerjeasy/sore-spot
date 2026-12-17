// @ts-check
/**
 * The repository's own history, read for mode backfill: which files the commits naming each
 * work item key (or another tracker's id) changed. Pure, but for the text git prints.
 */
import { FILES_PER_KEY, UMBRELLA_COMMITS } from './fixFileRules.mjs';
import { keysIn, refsIn } from './keys.mjs';

export { FILES_PER_KEY, UMBRELLA_COMMITS };
/** A commit naming more keys than this is a release note or a merge of many: it says nothing. */
export const MAX_KEYS_PER_COMMIT = 5;
/** A commit changing more files than this is a sweep, such as a reformat: it says nothing. */
export const MAX_FILES_PER_COMMIT = 200;

/**
 * Generated, vendored and binary files: they say nothing about where an incident sits. Files the
 * whole repository shares (lock files, lint and CI settings) are in fixFileRules.mjs. Patterns
 * without a slash match a name.
 */
export const DEFAULT_IGNORE = [
  '*.min.js',
  '*.min.css',
  '*.map',
  '*.snap',
  '*.png',
  '*.jpg',
  '*.jpeg',
  '*.gif',
  '*.ico',
  '*.pdf',
  '*.zip',
  '**/vendor/**',
  '**/node_modules/**',
  '**/third_party/**',
  '**/third-party/**',
  'dist/**',
  'build/**',
];

/**
 * A glob as a regular expression: "*" stays inside a folder, "**" crosses folders, and a
 * pattern with no slash matches a file's name wherever it is.
 * @param {string} glob
 * @returns {RegExp}
 */
export function globToRegExp(glob) {
  const anywhere = !glob.includes('/');
  let pattern = '';
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index] ?? '';
    if (glob.startsWith('**/', index)) {
      pattern += '(?:.*/)?';
      index += 2;
    } else if (glob.startsWith('**', index)) {
      pattern += '.*';
      index += 1;
    } else if (char === '*') pattern += '[^/]*';
    else if (char === '?') pattern += '[^/]';
    else pattern += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${anywhere ? '(?:.*/)?' : ''}${pattern}$`);
}

/**
 * @param {ReadonlyArray<string>} globs
 * @returns {(path: string) => boolean}
 */
export const ignoreTest = (globs) => {
  const patterns = globs.map(globToRegExp);
  return (path) => patterns.some((pattern) => pattern.test(path));
};

/**
 * @typedef {object} Commit
 * @property {string} sha
 * @property {string} message
 * @property {string[]} paths
 */

const RECORD = '\x1e';
const FIELD = '\x1f';
const FILES = '\x1d';

/**
 * The `git log` that reads every commit since a date, newest first, with the files each
 * changed. A merge commit lists what it brought in against its first parent, so "Merge pull
 * request #12 from acme/FERN-15-fix" names the pull request's files.
 * @param {string} since
 * @param {number} maxCommits
 */
export const logArgs = (since, maxCommits) => [
  'log',
  `--since=${since}`,
  `--max-count=${maxCommits}`,
  '--diff-merges=first-parent',
  '--name-only',
  `--format=${RECORD}%H${FIELD}%B${FILES}`,
];

/**
 * @param {string} output
 * @returns {Commit[]}
 */
export function parseLog(output) {
  return output
    .split(RECORD)
    .slice(1)
    .map((record) => {
      const [sha = '', rest = ''] = record.split(FIELD);
      const [message = '', files = ''] = rest.split(FILES);
      const paths = files
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      return { sha: sha.trim(), message, paths };
    });
}

/**
 * @typedef {object} Group
 * @property {string} [key] A Jira work item key.
 * @property {string} [ref] Another tracker's id.
 * @property {number} commits
 * @property {Map<string, number>} files How many of its commits changed each file.
 */

/**
 * @typedef {object} Grouping
 * @property {(path: string) => boolean} keep A file still in the repository, and not noise.
 * @property {RegExp} [extra] Another tracker's ids.
 */

/**
 * Every key's commits and files, as git reported them.
 * @param {ReadonlyArray<Commit>} commits
 * @param {Grouping} grouping
 * @returns {{ groups: Group[]; skipped: number }}
 */
export function groupCommits(commits, { keep, extra }) {
  /** @type {Map<string, Group>} */
  const groups = new Map();
  let skipped = 0;
  for (const commit of commits) {
    /** @type {Array<{ key?: string; ref?: string }>} */
    const named = [
      ...keysIn([commit.message]).map((key) => ({ key })),
      ...refsIn(commit.message, extra).map((ref) => ({ ref })),
    ];
    if (named.length === 0) continue;
    if (named.length > MAX_KEYS_PER_COMMIT || commit.paths.length > MAX_FILES_PER_COMMIT) {
      skipped += 1;
      continue;
    }
    const paths = commit.paths.filter(keep);
    for (const name of named) {
      const id = name.key ? `key:${name.key}` : `ref:${name.ref}`;
      const group = groups.get(id) ?? { ...name, commits: 0, files: new Map() };
      group.commits += 1;
      for (const path of paths) group.files.set(path, (group.files.get(path) ?? 0) + 1);
      groups.set(id, group);
    }
  }
  return { groups: [...groups.values()].filter((group) => group.files.size > 0), skipped };
}

/**
 * @typedef {object} Item
 * @property {string} [key]
 * @property {string} [ref]
 * @property {number} commits
 * @property {string[]} paths
 * @property {number} [leftOut] Files its commits changed less often, past FILES_PER_KEY: said
 *   in the summary, never sent.
 */

/**
 * The key or id an item is for.
 * @param {{ key?: string; ref?: string }} item
 */
export const idOf = (item) => item.key ?? item.ref ?? '';

/**
 * A key named by more than UMBRELLA_COMMITS commits: a tracking task, not one fix.
 * @param {{ commits: number }} group
 */
export const isUmbrella = (group) => group.commits > UMBRELLA_COMMITS;

/**
 * What one key sends: its most often changed files first, at most FILES_PER_KEY, and how many
 * were left out.
 * @param {Group} group
 * @returns {Item}
 */
export const toItem = (group) => {
  const ranked = [...group.files.entries()]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
    .map(([path]) => path);
  const leftOut = ranked.length - FILES_PER_KEY;
  return {
    ...(group.key ? { key: group.key } : { ref: group.ref }),
    commits: group.commits,
    paths: ranked.slice(0, FILES_PER_KEY),
    ...(leftOut > 0 ? { leftOut } : {}),
  };
};

/**
 * An item as the bridge takes it: what was left out stays in the summary.
 * @param {Item} item
 * @returns {Item}
 */
export const toSent = (item) => ({
  ...(item.key ? { key: item.key } : { ref: item.ref }),
  commits: item.commits,
  paths: item.paths,
});
