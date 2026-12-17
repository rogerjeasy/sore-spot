/**
 * "Why it ranks first" says why, in one sentence: how this follow-up compares with the next one
 * on the measure of the published rule that separates them. The dashboard gadget gives each row
 * the same reason, short.
 */
import { describe, expect, it } from 'vitest';
import { rankComparison, rowReason } from '../../src/shared/rankWords';

const row = (key: string, counts: Record<string, unknown> = {}) =>
  ({
    followUp: { id: key, key, title: key },
    incidents: 1,
    cameBack: 0,
    workWaiting: 0,
    runInto: 0,
    ageDays: 100,
    rank: 0,
    of: 3,
    ...counts,
  }) as never;

describe('rankComparison', () => {
  it('names the measure that put the first above the second, with both counts', () => {
    const rows = [
      row('MOBL-37', { rank: 1, cameBack: 101, cameBackAlerts: 161, ageDays: 1100 }),
      row('MOBL-28', { rank: 2, ageDays: 1900 }),
      row('ITO-9592', { rank: 3, ageDays: 600 }),
    ];
    expect(rankComparison(rows, 0)).toBe(
      'Ranks 1 of 3: above MOBL-28 because its incident came back on 101 separate days, against none for MOBL-28.',
    );
  });
  it('says when age alone decided, with the tie-break’s own words', () => {
    const rows = [
      row('MOBL-37', { rank: 1, cameBack: 101 }),
      row('MOBL-28', { rank: 2, ageDays: 1900 }),
      row('ITO-9592', { rank: 3, ageDays: 600 }),
    ];
    expect(rankComparison(rows, 1)).toBe(
      'Ranks 2 of 3: above ITO-9592 by age only, open 5 years against 20 months.',
    );
  });
  it('the last row says what put the one above it higher', () => {
    const rows = [
      row('A-1', { rank: 1, of: 2, runInto: 10 }),
      row('A-2', { rank: 2, of: 2, runInto: 2 }),
    ];
    expect(rankComparison(rows, 1)).toBe(
      'Ranks 2 of 2: below A-1, whose code was hit 10 times in 30 days, against 2 times for this one.',
    );
  });
  it('keeps the label check’s words when the label disagrees', () => {
    const rows = [
      row('A-1', {
        rank: 1,
        of: 2,
        workWaiting: 3,
        labelCheck: 'Ranks 1 of 2, though labelled Low.',
      }),
      row('A-2', { rank: 2, of: 2 }),
    ];
    expect(rankComparison(rows, 0)).toBe(
      'Ranks 1 of 2, though labelled Low: above A-2 because 3 work items wait on it, against none for A-2.',
    );
  });
  it('one follow-up alone', () => {
    expect(rankComparison([row('A-1', { rank: 1, of: 1 })], 0)).toBe(
      'The only unfinished follow-up.',
    );
  });
});

describe('rowReason, for a narrow row', () => {
  it('is short, and says the deciding measure', () => {
    const rows = [
      row('WMR-10', { runInto: 10, ageDays: 700 }),
      row('WMR-11', { runInto: 10, ageDays: 330 }),
      row('WMR-16', { runInto: 2, ageDays: 200 }),
    ];
    expect(rowReason(rows, 0)).toBe('Above WMR-11 by age only');
    expect(rowReason(rows, 1)).toBe('Above WMR-16 on hits: 10 against 2');
    expect(rowReason(rows, 2)).toBe('Below WMR-11 on hits: 2 against 10');
    expect(rowReason([rows[0]!], 0)).toBe('');
  });
});
