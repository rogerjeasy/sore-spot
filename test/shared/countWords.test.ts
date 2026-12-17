/**
 * One counting model on every surface: an incident leaves one sore spot, and a sore spot names
 * one or more follow-ups. Each number says which of the three it counts.
 */
import { describe, expect, it } from 'vitest';
import { oneNumberLine } from '../../src/shared/pressureWords';
import { soreSpotsTab } from '../../src/shared/tableWords';
import { scanLine } from '../../src/shared/startWords';

describe('the board says follow-ups, and the incidents they come from', () => {
  it('names both counts when they differ', () => {
    expect(oneNumberLine('unfinished', 3, 1900, 4)).toBe(
      '3 unfinished follow-ups, from 4 incidents; the oldest 5 years.',
    );
  });
  it('says nothing more when they agree or the incidents are unknown', () => {
    expect(oneNumberLine('unfinished', 3, 1900, 3)).toBe(
      '3 unfinished follow-ups; the oldest 5 years.',
    );
    expect(oneNumberLine('unfinished', 3, 1900)).toBe(
      '3 unfinished follow-ups; the oldest 5 years.',
    );
  });
});

describe('the sore spots tab says what it holds', () => {
  it.each([
    [0, 4, 'Sore spots (4 to review)'],
    [2, 0, 'Sore spots (2 open)'],
    [2, 4, 'Sore spots (2 open, 4 to review)'],
    [0, 0, 'Sore spots (0)'],
  ])('%i open, %i to review', (open, toReview, label) => {
    expect(soreSpotsTab(open, toReview)).toBe(label);
  });
});

describe('Start here counts incidents, and says so', () => {
  it('says incidents with an unfinished follow-up', () => {
    const line = scanLine({
      status: 'done',
      incidentsFound: 5,
      withUnfinished: 4,
      oldestDays: 1900,
    } as never);
    expect(line).toBe(
      'Found 5 resolved incidents with linked work. 4 of them have an unfinished follow-up, the oldest open 5 years.',
    );
  });
});
