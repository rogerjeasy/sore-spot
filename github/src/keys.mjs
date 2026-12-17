// @ts-check
/**
 * Jira work item keys, read as the Bitbucket companion reads them: "FERN-15" in a pull
 * request's title, or in its branch "fern/FERN-15-payouts". Upper case, as Jira writes them.
 * A project key is two or more letters, digits or underscores, starting with a letter; the
 * number is not followed by more letters or digits, nor by "-<digit>" as in CVE-2021-44228.
 */
const KEY = /(?<![A-Za-z0-9])([A-Z][A-Z0-9_]{1,9}-[1-9]\d*)(?![A-Za-z0-9]|-\d)/g;

/**
 * Words that look like keys and never are, in commit messages above all: UTF-8, SHA-256,
 * ISO-8601, RFC-7231, GPL-3, X86-64.
 */
const NOT_PROJECTS = new Set([
  'AES',
  'AGPL',
  'BSD',
  'CP',
  'CVE',
  'CWE',
  'ECMA',
  'ES',
  'GPL',
  'HTTP',
  'IEC',
  'IEEE',
  'IPV',
  'ISO',
  'LGPL',
  'MD',
  'MPL',
  'PEP',
  'RFC',
  'RSA',
  'SHA',
  'SSL',
  'TLS',
  'UTF',
  'WIN',
  'X86',
]);

/**
 * @param {string} key
 * @returns {boolean}
 */
const isKey = (key) => !NOT_PROJECTS.has(key.slice(0, key.lastIndexOf('-')));

/** The bridge reads at most this many keys from one request. */
export const MAX_KEYS = 10;

/**
 * Every key named in these texts, in order, each once.
 * @param {ReadonlyArray<string | undefined | null>} texts
 * @returns {string[]}
 */
export const keysIn = (texts) => [
  ...new Set(texts.flatMap((text) => ((text ?? '').match(KEY) ?? []).filter(isKey))),
];

/** One key at the start of a subject: "WMR-6 ...", "[WMR-6] ...", "WMR-6: ...", "WMR-6, ...". */
const LEADING = new RegExp(`^\\[?(${KEY.source})\\]?[:,]?(?:\\s+|$|(?=\\[))`);

/**
 * The keys a commit subject opens with, in order: "WMR-110: raise the pool (see WMR-6)" names
 * WMR-110 alone. A key further on is a mention, not the change itself.
 * @param {string | undefined | null} subject
 * @returns {string[]}
 */
export function leadingKeys(subject) {
  /** @type {string[]} */
  const keys = [];
  let rest = (subject ?? '').trim();
  for (let match = LEADING.exec(rest); match; match = LEADING.exec(rest)) {
    const key = match[1] ?? '';
    if (isKey(key) && !keys.includes(key)) keys.push(key);
    rest = rest.slice(match[0].length);
  }
  return keys;
}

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

/**
 * The `extra-key-pattern` input: a regular expression with one capture group, for ids of
 * another tracker that commits name, such as "Bug: (T\d+)" for Phabricator. Undefined when
 * the input is empty; an error, in plain words, when it is not such a pattern.
 * @param {string} source
 * @returns {RegExp | undefined}
 */
export function extraKeyPattern(source) {
  if (!source) return undefined;
  /** @type {RegExp} */
  let pattern;
  try {
    pattern = new RegExp(source, 'g');
  } catch {
    throw new Error(`The input "extra-key-pattern" is not a regular expression: ${source}`);
  }
  // An empty alternative always matches, so the match shows how many groups the pattern has.
  const groups = (new RegExp(`${source}|`).exec('') ?? []).length - 1;
  if (groups < 1)
    throw new Error('The input "extra-key-pattern" needs one capture group, such as Bug: (T\\d+).');
  return pattern;
}

/**
 * Every id the pattern's first group captures in this text, each once.
 * @param {string} text
 * @param {RegExp | undefined} pattern
 * @returns {string[]}
 */
export const refsIn = (text, pattern) =>
  pattern
    ? [...new Set([...text.matchAll(pattern)].map((match) => (match[1] ?? '').trim()))].filter(
        Boolean,
      )
    : [];
