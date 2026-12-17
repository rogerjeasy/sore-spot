// @ts-check
/**
 * Backfill's job summary. When files were sent, it says first how many keys and files went to
 * Sore Spot, and keeps the history's busiest keys folded away after: they are what the history
 * holds, not what was sent. Which keys were sent is never listed, as preflight.mjs explains: a
 * workflow's summary may be public, and a key Sore Spot knows names an incident.
 */
import { FILES_PER_KEY, idOf, UMBRELLA_COMMITS } from './history.mjs';

/** @typedef {import('./history.mjs').Item} Item */

/** At most this many rows: the busiest keys. */
const ROWS = 50;

/**
 * "1 key", "2 files"
 * @param {number} count
 * @param {string} one
 */
const plural = (count, one) => `${count} ${count === 1 ? one : `${one}s`}`;

/**
 * "10 of 14" when files were left out; the count alone otherwise.
 * @param {Item} item
 */
const filesOf = (item) =>
  item.leftOut
    ? `${item.paths.length} of ${item.paths.length + item.leftOut}`
    : `${item.paths.length}`;

/** At most this many umbrella tasks are named, one a line. */
const UMBRELLAS_NAMED = 10;

/**
 * Keys named by so many commits that they are tracking tasks, not fixes: nothing is proposed
 * for them, and the summary says so, one a line. "T349619: 595 commits — an umbrella task, no
 * files proposed."
 * @param {ReadonlyArray<{ key?: string; ref?: string; commits: number }>} umbrellas
 * @returns {string[]}
 */
export function umbrellaLines(umbrellas) {
  if (umbrellas.length === 0) return [];
  const named = [...umbrellas]
    .sort((a, b) => b.commits - a.commits || idOf(a).localeCompare(idOf(b)))
    .slice(0, UMBRELLAS_NAMED);
  const more = umbrellas.length - named.length;
  return [
    `${plural(umbrellas.length, 'key')} ${umbrellas.length === 1 ? 'was' : 'were'} named by more than ${UMBRELLA_COMMITS} commits: a tracking task, not one fix, so no files are proposed for ${umbrellas.length === 1 ? 'it' : 'them'}.`,
    ...named.map(
      (each) => `${idOf(each)}: ${each.commits} commits — an umbrella task, no files proposed.`,
    ),
    ...(more > 0 ? [`And ${plural(more, 'more umbrella task')}.`] : []),
  ];
}

/**
 * How many files were left out because a key changed more than FILES_PER_KEY; empty if none.
 * @param {ReadonlyArray<Item>} items
 */
export function leftOutLine(items) {
  const trimmed = items.filter((item) => item.leftOut);
  if (trimmed.length === 0) return '';
  const files = trimmed.reduce((sum, item) => sum + (item.leftOut ?? 0), 0);
  return `${plural(trimmed.length, 'key')} changed more than ${FILES_PER_KEY} files: only the ${FILES_PER_KEY} ${trimmed.length === 1 ? 'it' : 'each'} changed most are proposed, and ${plural(files, 'file')} ${trimmed.length === 1 ? 'it' : 'they'} changed less often ${files === 1 ? 'was' : 'were'} left out.`;
}

/**
 * The table for the log and the job summary: one row a key, most commits first.
 * @param {ReadonlyArray<Item>} items
 */
export function itemTable(items) {
  const shown = [...items].sort((a, b) => b.commits - a.commits).slice(0, ROWS);
  const rows = shown.map(
    (item) =>
      `| ${idOf(item)} | ${item.commits} | ${filesOf(item)} | ${item.paths.slice(0, 3).join(', ')}${item.paths.length > 3 ? ', …' : ''} |`,
  );
  const more = items.length > shown.length ? [`And ${items.length - shown.length} more keys.`] : [];
  return [
    '| Key | Commits | Files | Most changed |',
    '| --- | ---: | ---: | --- |',
    ...rows,
    ...more,
  ];
}

/**
 * What went to Sore Spot, in counts.
 * @param {ReadonlyArray<Item>} sent
 */
export const sentLine = (sent) =>
  `Sent to Sore Spot: ${plural(sent.length, 'key')}, ${plural(
    sent.reduce((files, item) => files + item.paths.length, 0),
    'file',
  )}.`;

/**
 * @param {object} parts
 * @param {string} [parts.first] Said before anything else: what was sent.
 * @param {string[]} parts.read What was read from the history, and what was left out of it.
 * @param {string[]} parts.lines What was done with it.
 * @param {string[]} parts.table The history's busiest keys.
 * @param {number} parts.keys How many keys the history names.
 */
export function summaryOf({ first, read, lines, table, keys }) {
  const text = ['### Sore Spot: past commits', ...(first ? [first] : []), ...read, ...lines];
  if (!first) return [...text, table.join('\n')].join('\n\n');
  const busiest = Math.min(keys, ROWS);
  return [
    ...text,
    "Which keys were sent is not listed: a workflow's summary may be public, and a key Sore Spot knows names an incident.",
    `<details><summary>Keys in this history: the ${busiest} busiest of ${keys}, sent or not</summary>`,
    [...table, ''].join('\n'),
    '</details>',
  ].join('\n\n');
}
