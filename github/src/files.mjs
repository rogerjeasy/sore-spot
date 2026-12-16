// @ts-check
/**
 * What a pull request changes, from GitHub's list of its files. Jira never sees which files a
 * change touched; this is where Sore Spot learns it.
 */

/** The bridge reads at most this many paths. */
export const MAX_PATHS = 500;

/**
 * @param {ReadonlyArray<string | undefined>} paths
 * @returns {string[]}
 */
const unique = (paths) => [.../** @type {Set<string>} */ (new Set(paths.filter(Boolean)))];

/**
 * Every path the change touches: a renamed file touches both its old and its new place.
 * @param {ReadonlyArray<import('./types').ChangedFile>} files
 * @returns {import('./types').Change}
 */
export function changeOf(files) {
  return {
    paths: unique(files.flatMap((file) => [file.previous_filename, file.filename])).slice(
      0,
      MAX_PATHS,
    ),
    renames: files
      .filter((file) => file.status === 'renamed' && file.previous_filename)
      .map((file) => ({ from: file.previous_filename ?? '', to: file.filename }))
      .slice(0, MAX_PATHS),
    kept: unique(
      files.filter((file) => file.status !== 'removed').map((file) => file.filename),
    ).slice(0, MAX_PATHS),
  };
}
