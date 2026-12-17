/** The board's ranked table: its columns, and how a cell says a count. */

/**
 * The ranked table's columns: the same on every board, a site's own or a sample's, so one
 * board reads like the other. A count at zero, or a follow-up with no owner, leaves its cell
 * empty; a column empty on every row is left out (rankedColumns).
 */
export const RANKED_COLUMNS = [
  'Rank',
  'Follow-up',
  'Open',
  'Owner',
  'Label',
  'Incidents',
  'Times hit (30 days)',
  'Work waiting',
  'Plans changed',
] as const;

type RankedColumn = (typeof RANKED_COLUMNS)[number];

interface ColumnFacts {
  owner?: { name?: string; accountId?: string };
  workWaiting: number;
  plansChanged: number;
}

/** Columns that may go: each is empty on a row when this says so. */
const MAY_GO: Partial<Record<RankedColumn, (row: ColumnFacts) => boolean>> = {
  Owner: (row) => !row.owner?.name && !row.owner?.accountId,
  'Work waiting': (row) => row.workWaiting === 0,
  'Plans changed': (row) => row.plansChanged === 0,
};

/**
 * The ranked table's columns for these rows: Owner, Work waiting and Plans changed are left
 * out when every row is empty there. An empty table keeps them all.
 */
export function rankedColumns(rows: readonly ColumnFacts[]): RankedColumn[] {
  return RANKED_COLUMNS.filter((column) => {
    const empty = MAY_GO[column];
    return !empty || rows.length === 0 || !rows.every(empty);
  });
}

/** A count in a table cell: empty at zero, so the numbers that are there stand out. */
export const countCell = (count: number): string => (count > 0 ? String(count) : '');

/** The counts the ranking compares before age, in its order (core/ranking). */
interface Compared {
  followUp: { id: string; key: string };
  incidents: number;
  cameBack: number;
  workWaiting: number;
  runInto: number;
}

const sameCounts = (a: Compared, b: Compared): boolean =>
  a.incidents === b.incidents &&
  a.cameBack === b.cameBack &&
  a.workWaiting === b.workWaiting &&
  a.runInto === b.runInto;

/** Rows put above the next one by age alone: each row's id, and the key of the row below it. */
export function aheadByAgeOnly(rows: readonly Compared[]): Map<string, string> {
  const said = new Map<string, string>();
  rows.forEach((row, index) => {
    const next = rows[index + 1];
    if (next && sameCounts(row, next)) said.set(row.followUp.id, next.followUp.key);
  });
  return said;
}

export const aheadByAgeLine = (belowKey: string): string => `Above ${belowKey} by age only`;

/** A follow-up whose incident has the same title as a higher one's: its repeats count there. */
export const sameTitleLine = (key: string): string => `Same incident title as ${key}`;

/**
 * The board's sore spots tab: one sore spot per incident, counted by state, so "Sore spots (4)"
 * never sits over "Open (0)".
 */
export function soreSpotsTab(open: number, toReview: number): string {
  const parts = [open ? `${open} open` : '', toReview ? `${toReview} to review` : ''].filter(
    Boolean,
  );
  return `Sore spots (${parts.length ? parts.join(', ') : '0'})`;
}
