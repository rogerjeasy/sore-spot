// @ts-check
/**
 * What a pull request changes, from GitHub's list of its files. Jira never sees which files a
 * change touched; this is where Sore Spot learns it.
 */

import { MAX_PATHS } from './batches.mjs';

export { MAX_PATHS } from './batches.mjs';

/**
 * @param {ReadonlyArray<string | undefined>} paths
 * @returns {string[]}
 */
const unique = (paths) => [.../** @type {Set<string>} */ (new Set(paths.filter(Boolean)))];

/**
 * Every path the change touches: a renamed file touches both its old and its new place. All of
 * them: a check sends them in batches (batches.mjs). What it left in place, for a merged pull
 * request's proposed files, is the first MAX_PATHS.
 * @param {ReadonlyArray<import('./types').ChangedFile>} files
 * @returns {import('./types').Change}
 */
export function changeOf(files) {
  return {
    paths: unique(files.flatMap((file) => [file.previous_filename, file.filename])),
    renames: files
      .filter((file) => file.status === 'renamed' && file.previous_filename)
      .map((file) => ({ from: file.previous_filename ?? '', to: file.filename })),
    kept: unique(
      files.filter((file) => file.status !== 'removed').map((file) => file.filename),
    ).slice(0, MAX_PATHS),
  };
}
