// @ts-check
/**
 * Backfill's job summary. When files were sent, it says first how many keys and files went to
 * Sore Spot, and keeps the history's busiest keys folded away after: they are what the history
 * holds, not what was sent. Which keys were sent is never listed, as preflight.mjs explains: a
 * workflow's summary may be public, and a key Sore Spot knows names an incident.
 */
import { idOf } from './history.mjs';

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
 * The table for the log and the job summary: one row a key, most commits first.
 * @param {ReadonlyArray<Item>} items
 */
export function itemTable(items) {
  const shown = [...items].sort((a, b) => b.commits - a.commits).slice(0, ROWS);
  const rows = shown.map(
    (item) =>
      `| ${idOf(item)} | ${item.commits} | ${item.paths.length} | ${item.paths.slice(0, 3).join(', ')}${item.paths.length > 3 ? ', …' : ''} |`,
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
 * @param {string} parts.read What was read from the history.
 * @param {string[]} parts.lines What was done with it.
 * @param {string[]} parts.table The history's busiest keys.
 * @param {number} parts.keys How many keys the history names.
 */
export function summaryOf({ first, read, lines, table, keys }) {
  const text = ['### Sore Spot: past commits', ...(first ? [first] : []), read, ...lines];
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
