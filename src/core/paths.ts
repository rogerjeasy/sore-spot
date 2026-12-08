/**
 * Identity of places (architecture, section 6.2).
 * A file is identified by repository and path together. A service by its name.
 */

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const SCP_LIKE = /^[^@/]+@([^:]+):(.+)$/;

/** A first segment that names a server: it holds a dot or a port, or is the local machine. */
const HOST = /^(?:localhost|[^/]*[.:][^/]*)$/i;

/**
 * Owner and name, lower case, with no scheme, credentials, host or ".git" suffix. Bitbucket
 * names a repository "acme/api"; an agent may say "https://bitbucket.org/acme/api.git" or
 * "git@bitbucket.org:acme/api.git". All of them are one repository, so all of them give
 * "acme/api". A host is dropped only when an owner and a name follow it, so "my.team/api"
 * keeps its owner, and a nested group ("gitlab.com/group/sub/api") keeps every level.
 */
export function normalizeRepository(address: string | undefined): string | undefined {
  const trimmed = address?.trim();
  if (!trimmed) return undefined;
  const scp = SCP_LIKE.exec(trimmed);
  const withoutScheme = scp ? `${scp[1]}/${scp[2]}` : trimmed.replace(SCHEME, '');
  const withoutUser = withoutScheme.replace(/^[^@/]+@/, '');
  const segments = withoutUser
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '')
    .toLowerCase()
    .split('/')
    .filter(Boolean);
  const [first] = segments;
  const hosted = segments.length >= 3 && first !== undefined && HOST.test(first);
  const identity = (hosted ? segments.slice(1) : segments).join('/');
  return identity || undefined;
}

/** Relative to the repository's root, with forward slashes. Case is kept: paths are exact. */
export function normalizePath(path: string): string {
  // One spelling per name: é typed as one character or as e plus an accent is the same file.
  return path
    .normalize('NFC')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^(\.\/)+/, '')
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/');
}

/** The longest path the store keeps. */
export const MAX_PATH_LENGTH = 400;
/**
 * Control and format characters, and line separators: nothing a real file name holds. Format
 * characters include bidi overrides and zero-width marks, which can make one path read as
 * another on a card or in a comment.
 */
const UNPRINTABLE = /[\p{Cc}\p{Cf}\u2028\u2029]/u;

/**
 * True for a path that can be stored and shown as it is: printable, and not too long.
 * Real repositories use `$`, `#`, `%` and letters outside ASCII, so those all pass.
 */
export const isPlainPath = (path: string): boolean =>
  path.trim().length > 0 && path.length <= MAX_PATH_LENGTH && !UNPRINTABLE.test(path);

/** A tool's inputs are single values, so a list of paths travels as one string. */
export function parsePathList(text: string | undefined, limit = 200): string[] {
  if (!text) return [];
  const paths = text
    .split(/[\n,]/)
    .map(normalizePath)
    .filter((path) => path.length > 0);
  return [...new Set(paths)].slice(0, limit);
}

/** Two records name the same service when their names agree, whatever the case or spacing. */
export function serviceKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

const escapeRegExp = (text: string): string => text.replace(/[.+^${}()|[\]\\]/g, '\\$&');

/**
 * A glob, read one token at a time: `**\/` is any number of whole directories, `**` is
 * anything, `*` is anything within one name, `?` is one character within one name.
 */
function globToRegExp(glob: string): RegExp {
  const tokens = glob.match(/\*\*\/|\*\*|\*|\?|[^*?]+/g) ?? [];
  const pattern = tokens
    .map((token) => {
      if (token === '**/') return '(?:[^/]*/)*';
      if (token === '**') return '.*';
      if (token === '*') return '[^/]*';
      if (token === '?') return '[^/]';
      return escapeRegExp(token);
    })
    .join('');
  return new RegExp(`^${pattern}$`);
}

/** Files that say nothing, such as lock files and generated files, are left out of matching. */
export function createSilentFileTest(patterns: readonly string[]): (path: string) => boolean {
  const tests = patterns.map(globToRegExp);
  return (path) => tests.some((test) => test.test(path));
}
