/** The board's numbers in words: a number at zero is said once, never drawn as a tile. */
import { describe, expect, it } from 'vitest';
import {
  BOARD_NUMBER,
  gadgetTotalsLine,
  whyFirstLine,
  zeroNumbersLine,
} from '../../src/shared/pressureWords';
import type { FollowUpPressure } from '../../src/shared/views/pressure';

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

const row = (key: string, counts: Partial<FollowUpPressure> = {}): FollowUpPressure =>
  ({
    followUp: { id: key, key, title: key },
    incidents: 1,
    cameBack: 0,
    workWaiting: 0,
    runInto: 0,
    ageDays: 10,
    ...counts,
  }) as FollowUpPressure;

describe('why the first follow-up ranks first', () => {
  it('names the measure that decided it, and its label when the label disagrees', () => {
    const rows = [
      row('T216140', { runInto: 9, labelCheck: 'Its label says Low.', priorityName: 'Low' }),
      row('T2', { runInto: 3 }),
      row('T3', { runInto: 1 }),
    ];
    expect(whyFirstLine(rows)).toBe(
      'Labelled Low, yet changes hit its code 9 times in 30 days, more than any other follow-up.',
    );
  });

  it('follows the rule’s order: incidents that share it come before work waiting', () => {
    const rows = [row('A', { incidents: 2 }), row('B', { workWaiting: 4 })];
    expect(whyFirstLine(rows)).toBe('2 incidents share it, more than any other follow-up.');
  });

  it('compares with the second only when a lower row has more of the same measure', () => {
    const rows = [
      row('A', { incidents: 2, workWaiting: 2 }),
      row('B', { incidents: 2, workWaiting: 1 }),
      row('C', { incidents: 1, workWaiting: 5 }),
    ];
    expect(whyFirstLine(rows)).toBe('2 work items wait on it, more than B, ranked second.');
  });

  it('says age as "longer", and says a single follow-up plainly', () => {
    expect(whyFirstLine([row('A', { ageDays: 40 }), row('B')])).toBe(
      'It has been open 40 days, longer than any other follow-up.',
    );
    expect(whyFirstLine([row('A')])).toBe('It is the only unfinished follow-up.');
    expect(whyFirstLine([])).toBe('');
  });
});
