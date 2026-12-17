/**
 * A follow-up cures only its own sore spots. A change that ships the follow-up of A and also
 * touches B is judged on B as any other change would be, and B's card stays answerable.
 */
import { describe, expect, it } from 'vitest';
import { decideOutcome } from '../../src/core/outcome';
import { toBridgeReply } from '../../src/shared/bridge/reply';
import type { CardView, CheckResult } from '../../src/shared/views/card';

const cure = {
  state: 'open',
  asked: 'nothing',
  answered: false,
  waiting: false,
  cure: true,
} as const;

describe('decideOutcome: the cure exempts only the sore spots it cures', () => {
  it("the reviewer's scenario: the follow-up of A does not pass over B, unanswered", () => {
    const b = { state: 'open', asked: 'answer', answered: false, waiting: false } as const;
    expect(decideOutcome([cure, b])).toBe('answer_needed');
  });
  it('B answered "waiting" makes the change wait', () => {
    const b = { state: 'open', asked: 'answer', answered: true, waiting: true } as const;
    expect(decideOutcome([cure, b])).toBe('waiting');
  });
  it('B answered: the change is the cure', () => {
    const b = { state: 'open', asked: 'answer', answered: true, waiting: false } as const;
    expect(decideOutcome([cure, b])).toBe('cure');
  });
  it('B asks for nothing: the change is the cure', () => {
    const b = { state: 'proposed', asked: 'nothing', answered: false, waiting: false } as const;
    expect(decideOutcome([cure, b])).toBe('cure');
  });
  it('the cure alone', () => {
    expect(decideOutcome([cure])).toBe('cure');
  });
  it("the reviewer's case: WMR-6 tidy varnish deletes the stopgap, and its own card asks", () => {
    // The pull request names the follow-up's key, so it is the cure; at a level that asks,
    // its own sore spot still needs an answer.
    const own = {
      state: 'open',
      asked: 'answer',
      answered: false,
      waiting: false,
      cure: true,
    } as const;
    expect(decideOutcome([own])).toBe('answer_needed');
    expect(decideOutcome([{ ...own, answered: true }])).toBe('cure');
  });
  it('at "confirm", the cure waits for a person like any other change', () => {
    const own = {
      state: 'open',
      asked: 'answer_with_confirmation',
      answered: false,
      waiting: false,
      cure: true,
    } as const;
    expect(decideOutcome([own])).toBe('answer_needed');
  });
  it('hands off on B outranks the cure of A', () => {
    const b = { state: 'open', asked: 'person_only', answered: false, waiting: false } as const;
    expect(decideOutcome([cure, b])).toBe('hands_off');
  });
});

const card = (soreSpotId: string, asked: CardView['asked']): CardView => ({
  soreSpotId,
  state: 'open',
  form: 'restricted',
  world: 'real',
  sameCause: false,
  places: [],
  team: 'Payments team',
  asked,
});

const result = (change: Partial<CheckResult>): CheckResult => ({
  outcome: 'answer_needed',
  cards: [card('A', 'nothing'), card('B', 'answer')],
  moreCount: 0,
  rehearsal: false,
  matchedByPathOnly: false,
  workItem: { id: 'w', key: 'DEV-1', title: 'Fix' },
  cureFor: [{ id: 'w', key: 'DEV-1', title: 'Fix' }],
  curedSoreSpots: ['A'],
  ...change,
});

describe('the pull request reply: the other cards stay answerable', () => {
  it('B can be answered; A, the cured one, cannot', () => {
    const reply = toBridgeReply(result({}));
    expect(reply.passes).toBe(false);
    const byId = new Map(reply.cards.map((each) => [each.soreSpotId, each.answerable]));
    expect(byId.get('B')).toBe(true);
    expect(byId.get('A')).toBe(false);
  });
  it('a cure card with an older answer still cannot be answered', () => {
    const answered: CardView = {
      ...card('A', 'nothing'),
      currentAnswer: {
        id: 'x',
        kind: 'not_affected',
        line: 'docs',
        by: {},
        actorKind: 'person',
        at: '2026-01-01',
        unconfirmed: false,
      },
    };
    const reply = toBridgeReply(result({ outcome: 'cure', cards: [answered] }));
    expect(reply.passes).toBe(true);
    expect(reply.cards[0]?.answerable).toBe(false);
  });
});
