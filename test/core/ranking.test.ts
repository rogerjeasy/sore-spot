import { describe, expect, it } from 'vitest';
import type { Rankable } from '../../src/core/ranking';
import { labelDisagrees, rankFollowUps, sameIncidentTitle } from '../../src/core/ranking';

const item = (id: string, change: Partial<Rankable> = {}): Rankable => ({
  id,
  incidents: 1,
  cameBack: 0,
  workWaiting: 0,
  runInto: 0,
  ageDays: 10,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...change,
});

describe('rankFollowUps: a sort by a published order, no score', () => {
  it.each([
    ['more incidents first', item('a'), item('b', { incidents: 2 }), 'b'],
    ['then incidents that came back', item('a'), item('b', { cameBack: 1 }), 'b'],
    ['then work waiting', item('a'), item('b', { workWaiting: 1 }), 'b'],
    ['then times run into', item('a'), item('b', { runInto: 3 }), 'b'],
    ['then age', item('a'), item('b', { ageDays: 11 }), 'b'],
    [
      'ties go to the older follow-up',
      item('a', { createdAt: '2026-02-01' }),
      item('b', { createdAt: '2026-01-01' }),
      'b',
    ],
    ['then by id, so the order is stable', item('b'), item('a'), 'a'],
    [
      'incidents outrank everything below',
      item('a', { incidents: 2 }),
      item('b', { cameBack: 9, workWaiting: 9, runInto: 99 }),
      'a',
    ],
    [
      'came back outranks waiting work',
      item('a', { cameBack: 1 }),
      item('b', { workWaiting: 9 }),
      'a',
    ],
  ])('%s', (_label, first, second, top) => {
    expect(rankFollowUps([first, second])[0]?.id).toBe(top);
  });

  it('returns a new array and leaves the input alone', () => {
    const input = [item('a'), item('b', { incidents: 3 })];
    const ranked = rankFollowUps(input);
    expect(ranked).not.toBe(input);
    expect(input[0]?.id).toBe('a');
  });
});

describe('labelDisagrees: top quarter of the board, lower half of the scale', () => {
  it.each([
    [1, 8, 3, 5, true],
    [2, 8, 4, 5, true],
    [3, 8, 4, 5, false],
    [1, 8, 1, 5, false],
    [1, 8, 2, 5, false],
    [1, 1, 3, 5, true],
    [1, 0, 3, 5, false],
    [1, 4, 3, 0, false],
    [1, 3, 2, 4, true],
  ])('rank %i of %i, priority %i of %i: %s', (rank, total, priorityLevel, scaleSize, speaks) => {
    expect(labelDisagrees({ rank, total, priorityLevel, scaleSize })).toBe(speaks);
  });
});

describe('sameIncidentTitle: follow-ups whose incidents share a title', () => {
  it('points each later row at the first row of the same incident title', () => {
    const said = sameIncidentTitle([
      { id: 'a', key: 'MOBL-37', titles: ['Billing system is sending duplicate bills'] },
      { id: 'b', key: 'MOBL-28', titles: ['Scalability issue'] },
      { id: 'c', key: 'ITO-9592', titles: ['[P1] Billing system is sending duplicate bills!'] },
    ]);
    expect(Object.fromEntries(said)).toEqual({ c: 'MOBL-37' });
  });

  it('says nothing of a title with no letters, or of rows with no incident title', () => {
    const said = sameIncidentTitle([
      { id: 'a', key: 'A-1', titles: ['123'] },
      { id: 'b', key: 'A-2', titles: ['456'] },
      { id: 'c', key: 'A-3', titles: [] },
    ]);
    expect(said.size).toBe(0);
  });
});
