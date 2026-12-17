/** The board's numbers in words: a number at zero is said once, never drawn as a tile. */
import { describe, expect, it } from 'vitest';
import { BOARD_NUMBER, gadgetTotalsLine, zeroNumbersLine } from '../../src/shared/pressureWords';

describe('the board’s numbers', () => {
  it('names work items waiting on a follow-up, singular and plural right', () => {
    expect(BOARD_NUMBER.waiting(1)).toBe('work item waiting on a follow-up');
    expect(BOARD_NUMBER.waiting(3)).toBe('work items waiting on a follow-up');
    expect(BOARD_NUMBER.unfinished(2)).toBe('unfinished follow-ups');
  });

  it('says the zeros once, in one sentence', () => {
    expect(zeroNumbersLine([])).toBe('');
    expect(zeroNumbersLine(['waiting'])).toBe('No work item is waiting on a follow-up.');
    expect(zeroNumbersLine(['waiting', 'plansChanged'])).toBe(
      'No work item is waiting on a follow-up, and no plan changed after a warning in the last 30 days.',
    );
  });

  it('leaves the gadget’s waiting total out when it is zero', () => {
    expect(gadgetTotalsLine({ unfinishedFollowUps: 4, workWaiting: 0 })).toBe(
      '4 unfinished follow-ups',
    );
    expect(gadgetTotalsLine({ unfinishedFollowUps: 1, workWaiting: 2 })).toBe(
      '1 unfinished follow-up · 2 work items waiting on a follow-up',
    );
  });
});
