import { describe, expect, it } from 'vitest';
import { renderForAgent } from '../../src/shared/agentText';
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
  it('names who confirmed it, so an agent need not ask', () => {
    const text = renderForAgent(result(answer({ confirmedBy: { accountId: 'u2', name: 'Sam' } })));
    expect(text).toContain(
      'Current answer: not affected. "Only fixes spelling in comments" Confirmed by Sam.',
    );
  });
  it('still says when nobody has confirmed it yet', () => {
    const text = renderForAgent(result(answer({ unconfirmed: true })));
    expect(text).toContain('It is unconfirmed: a person must confirm it.');
    expect(text).not.toContain('Confirmed by');
  });
});
