/** The board's numbers in words: a number at zero is said once, never drawn as a tile. */
import { describe, expect, it } from 'vitest';
import {
  asksLine,
  asksUntilLine,
  BOARD_NUMBER,
  compactLine,
  gadgetTotalsLine,
  hitsLine,
  oneNumberLine,
  RANK_LINK,
  rankLine,
  whyFirst,
  whyFirstLine,
  zeroNumbersLine,
} from '../../src/shared/pressureWords';
import { cameBackLine, cameBackShort } from '../../src/shared/cameBackWords';
import { countCell, RANKED_COLUMNS } from '../../src/shared/tableWords';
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

  it('says one number alone as a sentence, not a stretched tile', () => {
    expect(oneNumberLine('unfinished', 7, 800)).toBe(
      '7 unfinished follow-ups; the oldest 2 years.',
    );
    expect(oneNumberLine('unfinished', 1, 40)).toBe('1 unfinished follow-up, open 40 days.');
    expect(oneNumberLine('waiting', 1)).toBe('1 work item waiting on a follow-up.');
    expect(oneNumberLine('plansChanged', 2)).toBe(
      '2 plans changed after a warning in the last 30 days.',
    );
  });

  it('names the row in a button repeated on every row, for a screen reader', () => {
    expect(RANK_LINK.here('WMR-6')).toBe('Why WMR-6 ranks here');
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
      row('T216140', {
        runInto: 9,
        labelCheck: 'Ranks 1 of 3, though labelled Low.',
        priorityName: 'Low',
      }),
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

describe('a first place decided by age alone, after a tie on hits', () => {
  it('says the tie on hits first, then that it is the oldest', () => {
    const rows = [
      row('WMR-10', { runInto: 10, ageDays: 760 }),
      row('WMR-11', { runInto: 10, ageDays: 341 }),
      row('WMR-14', { runInto: 10, ageDays: 30 }),
      row('WMR-16', { runInto: 2, ageDays: 210 }),
    ];
    const why = whyFirst(rows);
    expect(why.line).toBe(
      'Tied with 2 others on hits (10 in 30 days); it ranks first because it is the oldest, open 2 years.',
    );
    expect(why.line).not.toContain('longer than any other');
    expect(why.measures).toEqual(['runInto', 'ageDays']);
  });

  it('says one other in the singular', () => {
    const rows = [row('A', { runInto: 4, ageDays: 90 }), row('B', { runInto: 4, ageDays: 20 })];
    expect(whyFirstLine(rows)).toBe(
      'Tied with 1 other on hits (4 in 30 days); it ranks first because it is the oldest, open 3 months.',
    );
  });

  it('with no hits at all, age is the reason and is said as before', () => {
    expect(whyFirstLine([row('A', { ageDays: 40 }), row('B')])).toBe(
      'It has been open 40 days, longer than any other follow-up.',
    );
  });
});

describe('a recurrence that may be one alert repeating never leads on its own', () => {
  it('falls back to the next measure on which the first beats the second', () => {
    const rows = [
      row('MOBL-37', { cameBack: 161, cameBackAlertLike: true, workWaiting: 2 }),
      row('MOBL-2', { cameBack: 3, workWaiting: 1 }),
    ];
    const why = whyFirst(rows);
    expect(why.line).toBe(
      '2 work items wait on it, more than any other follow-up. Its incident also came back 161 times (matched by title; may be one alert repeating).',
    );
    expect(why.measures).toEqual(['workWaiting', 'cameBack']);
    expect(compactLine(rows[0] as FollowUpPressure, why.measures)).toBe('open 10 days');
  });
  it('says it with the doubt when no other measure puts the first ahead', () => {
    const rows = [
      row('MOBL-37', { cameBack: 161, cameBackAlertLike: true }),
      row('MOBL-2', { runInto: 5 }),
    ];
    expect(whyFirstLine(rows)).toBe(
      'Its incident came back 161 times since it opened (matched by title; may be one alert repeating), more than any other follow-up.',
    );
  });
});

describe('a follow-up’s pressure in one line', () => {
  it('leaves "0 waiting" out, as every number at zero is', () => {
    const quiet = row('T1', { runInto: 9, ageDays: 363, priorityName: 'Low' });
    expect(compactLine(quiet)).toBe('Hit 9 times in 30 days · open 12 months · labelled Low');
    expect(compactLine({ ...quiet, workWaiting: 2 })).toBe(
      'Hit 9 times in 30 days · 2 waiting · open 12 months · labelled Low',
    );
  });

  it('always says a hit count with its window, and an age the one way', () => {
    expect(hitsLine(1)).toBe('Hit 1 time in 30 days');
    expect(hitsLine(9)).toBe('Hit 9 times in 30 days');
    expect(compactLine(row('T1', { runInto: 2, ageDays: 59 }))).toBe(
      'Hit 2 times in 30 days · open 59 days',
    );
    expect(compactLine(row('T1', { ageDays: 800 }))).toBe('open 2 years');
  });

  it('leaves "Hit 0 times" out too: a zero never undercuts the follow-up beside it', () => {
    const fresh = row('T1', { ageDays: 20, priorityName: 'High' });
    expect(compactLine(fresh)).toBe('open 20 days · labelled High');
  });

  it('leaves out the measure the reason line already says, so each fact is said once', () => {
    const rows = [
      row('MOBL-37', { cameBack: 161, ageDays: 1100, priorityName: 'Highest' }),
      row('MOBL-2', { cameBack: 3 }),
    ];
    const why = whyFirst(rows);
    expect(why.measures).toEqual(['cameBack']);
    expect(why.line).toBe(
      'Its incident came back 161 times since it opened (matched by title), more than any other follow-up.',
    );
    expect(compactLine(rows[0] as FollowUpPressure, why.measures)).toBe(
      'open 3 years · labelled Highest',
    );
  });

  it('says a recurrence was matched by title, and when it may be one alert repeating', () => {
    const recurring = row('T1', { cameBack: 3, ageDays: 20 });
    expect(compactLine(recurring)).toBe(
      'Its incident came back 3 times (matched by title) · open 20 days',
    );
    expect(compactLine({ ...recurring, cameBack: 161, cameBackAlertLike: true })).toBe(
      'Its incident came back 161 times (matched by title; may be one alert repeating) · open 20 days',
    );
  });

  it('says the rank with the label only when they disagree', () => {
    const first = row('T1', { rank: 1, of: 7 });
    expect(rankLine(first)).toBe('Ranks 1 of 7 among unfinished follow-ups.');
    expect(rankLine({ ...first, labelCheck: 'Ranks 1 of 7, though labelled Low.' })).toBe(
      'Ranks 1 of 7, though labelled Low.',
    );
  });

  it('names the places where agents must ask by what they are', () => {
    const files = row('T1', {
      agentsMustAskIn: 7,
      agentsMustAskKinds: { files: 7, services: 0, repositories: 0 },
    });
    // Second to what the follow-up costs people, and shorter.
    expect(asksLine(files)).toBe(
      'Once it ships, agents may change its 7 files without a sign-off.',
    );
    const mixed = row('T1', {
      agentsMustAskIn: 3,
      agentsMustAskKinds: { files: 2, services: 1, repositories: 0 },
    });
    expect(asksUntilLine(mixed)).toBe(
      'Until it is in production, agents changing its 2 files and 1 service need a person’s sign-off.',
    );
    expect(asksLine(row('T1', { agentsMustAskIn: 0 }))).toBe('');
  });
});

describe('the ranked table', () => {
  it('has the same columns on every board, and leaves a zero cell empty', () => {
    expect(RANKED_COLUMNS).toEqual([
      'Rank',
      'Follow-up',
      'Open',
      'Owner',
      'Label',
      'Incidents',
      'Times hit (30 days)',
      'Work waiting',
      'Plans changed',
    ]);
    expect(countCell(0)).toBe('');
    expect(countCell(3)).toBe('3');
  });
});

describe('repeats by title, said as separate days with the alerts beside them', () => {
  it('says separate days first and the alerts with the same title after', () => {
    expect(cameBackLine({ cameBack: 4, cameBackAlerts: 161 })).toBe(
      'came back on 4 separate days (161 alerts with the same title)',
    );
    expect(cameBackLine({ cameBack: 1, cameBackAlerts: 1 })).toBe(
      'came back on 1 day (1 alert with the same title)',
    );
  });

  it('keeps the doubt when the count is still large', () => {
    expect(
      cameBackLine(
        { cameBack: 25, cameBackAlerts: 161, cameBackAlertLike: true },
        ' since it opened',
      ),
    ).toBe(
      'came back on 25 separate days since it opened (161 alerts with the same title; may be one alert repeating)',
    );
  });

  it('says an older reading, counted before episodes, the way it was counted', () => {
    expect(cameBackLine({ cameBack: 3 })).toBe('came back 3 times (matched by title)');
  });

  it('puts it in a lozenge and a quiet note for a narrow cell', () => {
    expect(cameBackShort({ cameBack: 4, cameBackAlerts: 161, cameBackAlertLike: true })).toEqual({
      lozenge: 'came back on 4 days',
      note: '161 alerts with the same title; may be one alert repeating',
    });
    expect(cameBackShort({ cameBack: 3 })).toEqual({
      lozenge: 'came back 3×',
      note: 'matched by title',
    });
  });

  it('is what the one-line summary and the reason line say', () => {
    const rows = [
      row('MOBL-37', { cameBack: 4, cameBackAlerts: 161, ageDays: 20 }),
      row('MOBL-2', { cameBack: 1, cameBackAlerts: 1 }),
    ];
    expect(compactLine(rows[0] as FollowUpPressure)).toBe(
      'Its incident came back on 4 separate days (161 alerts with the same title) · open 20 days',
    );
    expect(whyFirstLine(rows)).toBe(
      'Its incident came back on 4 separate days since it opened (161 alerts with the same title), more than any other follow-up.',
    );
  });
});
