/** The ranked table leaves out a column that is empty on every row. */
import { describe, expect, it } from 'vitest';
import { RANKED_COLUMNS, rankedColumns } from '../../src/shared/tableWords';

const row = (extra: Record<string, unknown> = {}) => ({
  workWaiting: 0,
  plansChanged: 0,
  ...extra,
});

describe('the ranked table’s columns', () => {
  it('hides Owner, Work waiting and Plans changed when every row is empty there', () => {
    expect(rankedColumns([row(), row()])).toEqual([
      'Rank',
      'Follow-up',
      'Open',
      'Label',
      'Incidents',
      'Times hit (30 days)',
    ]);
  });

  it('keeps each one that any row fills', () => {
    expect(
      rankedColumns([row(), row({ owner: { name: 'Mitch Davis' }, plansChanged: 1 })]),
    ).toEqual(RANKED_COLUMNS.filter((column) => column !== 'Work waiting'));
    expect(rankedColumns([row({ workWaiting: 2 })])).toContain('Work waiting');
  });

  it('keeps every column on an empty table, so it still says what would fill it', () => {
    expect(rankedColumns([])).toEqual([...RANKED_COLUMNS]);
  });
});
