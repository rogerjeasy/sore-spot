import { describe, expect, it } from 'vitest';
import { renderForAgent } from '../../src/shared/agentText';
import { CONFIRM_ALL } from '../../src/shared/verdictWords';
import type { AnswerView, CardView, CheckResult } from '../../src/shared/views/card';

const answer = (change: Partial<AnswerView> = {}): AnswerView => ({
  id: 'a1',
  kind: 'not_affected',
  line: 'Only fixes spelling in comments',
  by: { accountId: 'u1', name: 'Dana' },
  actorKind: 'agent',
  at: '2026-12-16T20:00:00.000Z',
  unconfirmed: false,
  ...change,
});

const result = (current: AnswerView): CheckResult => ({
  outcome: 'note',
  cards: [
    {
      soreSpotId: 's1',
      state: 'open',
      form: 'full',
      world: 'real',
      sameCause: false,
      places: [{ entryId: 'e', kind: 'file', place: 'src/billing/charge.ts' }],
      team: 'Payments team',
      asked: 'answer',
      currentAnswer: current,
      story: {
        incident: {
          id: 'i',
          key: 'INC-7',
          title: 'Bills sent twice',
          occurredAt: '2026-03-02T10:00:00.000Z',
        },
        whatHappened: 'A retry charged twice',
        watchFor: 'Do not add retries',
        stillOpen: [],
        done: [],
        also: [],
        servicesOnly: false,
      },
    } as CardView,
  ],
  moreCount: 0,
  rehearsal: false,
  matchedByPathOnly: false,
});

describe('an answer a person confirmed', () => {
  it('names who confirmed it and when, and says nothing more is needed', () => {
    const confirmed = answer({
      confirmedBy: { accountId: 'u2', name: 'Sam' },
      confirmedAt: '2026-12-16T21:00:00.000Z',
    });
    const text = renderForAgent(result(confirmed));
    expect(text.split('\n')[0]).toBe(
      'Result: go ahead. Each sore spot below is answered, and confirmed where a person must confirm.',
    );
    expect(text).toContain(
      'Answer: not affected, given by an agent for Dana, 16 December 2026: "Only fixes spelling in comments"',
    );
    expect(text).toContain(
      'Confirmed by Sam, 16 December 2026. Nothing more is needed for this sore spot.',
    );
  });
  it('still says when nobody has confirmed it yet, and who must', () => {
    const text = renderForAgent({
      ...result(answer({ unconfirmed: true })),
      outcome: 'answer_needed',
    });
    expect(text.split('\n')[0]).toMatch(/^Result: waiting for a person to confirm\./);
    expect(text).toContain('Not confirmed yet.');
    expect(text).toContain('A person confirms the answers on');
    expect(text).toContain('Ask: Payments team.');
    expect(text).not.toContain('Confirmed by');
  });
  it('says plainly when no confirmation is needed', () => {
    expect(renderForAgent(result(answer()))).toContain(
      'No confirmation is needed. Nothing more is needed for this sore spot.',
    );
  });
});

describe('one confirmation for every answer on a work item', () => {
  it('names the count on the button, and says what was confirmed and what was left', () => {
    expect(CONFIRM_ALL.button(1)).toBe('Confirm this answer');
    expect(CONFIRM_ALL.button(2)).toBe('Confirm 2 answers');
    expect(CONFIRM_ALL.done(2, 'WMR-109', 0)).toBe(
      'Confirmed 2 answers on WMR-109. They now stand with your name behind them.',
    );
    expect(CONFIRM_ALL.done(1, 'WMR-109', 1)).toBe(
      'Confirmed 1 answer on WMR-109. It now stands with your name behind it. 1 answer is left for someone else: the agent works for you.',
    );
  });
});
