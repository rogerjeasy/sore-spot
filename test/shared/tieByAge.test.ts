/** The ranked table says so wherever only age put one follow-up above the next. */
import { describe, expect, it } from 'vitest';
import { aheadByAgeOnly, aheadByAgeLine, sameTitleLine } from '../../src/shared/tableWords';

const row = (key: string, counts: Partial<Record<string, number>> = {}) => ({
  followUp: { id: key, key, title: key },
  incidents: 1,
  cameBack: 0,
  workWaiting: 0,
  runInto: 10,
  ageDays: 100,
  ...counts,
});

describe('the age tie-break, said where it decided', () => {
  it('marks a row above the next one only by age', () => {
    const rows = [
      row('WMR-10', { ageDays: 700 }),
      row('WMR-11', { ageDays: 330 }),
      row('WMR-12', { runInto: 4, ageDays: 900 }),
    ];
    expect(Object.fromEntries(aheadByAgeOnly(rows))).toEqual({ 'WMR-10': 'WMR-11' });
    expect(aheadByAgeLine('WMR-11')).toBe('Above WMR-11 by age only');
  });

  it('says nothing when a count decided', () => {
    const rows = [row('A-1', { workWaiting: 1 }), row('A-2', { ageDays: 900 })];
    expect(aheadByAgeOnly(rows).size).toBe(0);
  });
});

describe('a follow-up whose incident has the same title as a higher one', () => {
  it('names the higher one', () => {
    expect(sameTitleLine('MOBL-37')).toBe('Same incident title as MOBL-37');
  });
});
