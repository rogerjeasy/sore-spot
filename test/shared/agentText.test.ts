import { describe, expect, it } from 'vitest';
import { cardStoryLines, renderForAgent } from '../../src/shared/agentText';
import { toBridgeReply } from '../../src/shared/bridge/reply';
import type { CardView, CheckResult } from '../../src/shared/views/card';

const card = (change: Partial<CardView> = {}): CardView => ({
  soreSpotId: 's1',
  state: 'open',
  form: 'full',
  world: 'real',
  sameCause: false,
  places: [{ entryId: 'e', kind: 'file', place: 'src/billing/charge.ts' }],
  team: 'Payments team',
  asked: 'answer',
  story: {
    incident: {
      id: 'i',
      key: 'INC-7',
      title: 'Bills sent twice',
      occurredAt: '2026-03-02T10:00:00.000Z',
    },
    whatHappened: 'A retry charged twice',
    watchFor: 'Do not add retries',
    stillOpen: [
      {
        id: 'f',
        key: 'OPS-1',
        title: 'Idempotency keys',
        done: false,
        declined: false,
        ageDays: 40,
        runInto: 3,
        waiting: 1,
      },
    ],
    done: [],
    also: [],
    servicesOnly: false,
  },
  ...change,
});

const result = (change: Partial<CheckResult> = {}): CheckResult => ({
  outcome: 'answer_needed',
  cards: [card()],
  moreCount: 0,
  rehearsal: false,
  matchedByPathOnly: false,
  ...change,
});

describe('renderForAgent: the facts, and what is asked', () => {
  it('says nothing is recorded, and never that the code is safe', () => {
    const text = renderForAgent(result({ outcome: 'nothing', cards: [] }));
    expect(text).toBe(
      'Result: No recorded incident has left a sore spot here. This does not mean the code is safe.',
    );
  });
  it('gives the story, the open follow-up and the question', () => {
    const text = renderForAgent(result());
    expect(text).toContain('Result: answer needed.');
    expect(text).toContain('--- sore spot id: s1');
    expect(text).toContain('INC-7');
    expect(text).toContain('Watch for: Do not add retries.');
    expect(text).toContain('Still open: OPS-1 Idempotency keys');
    expect(text).toContain('Answer with one of: not affected, plan changed, waiting.');
  });
  it('tells an agent to stop at hands off, whatever answer exists', () => {
    const text = renderForAgent(
      result({ outcome: 'hands_off', cards: [card({ asked: 'person_only' })] }),
    );
    expect(text).toContain('Stop.');
    expect(text).toContain('Do not edit these places.');
  });
  it('a restricted card names the team and nothing of the incident', () => {
    const text = renderForAgent(
      result({ cards: [card({ form: 'restricted', story: undefined })] }),
    );
    expect(text).toContain('Ask: Payments team.');
    expect(text).not.toContain('INC-7');
  });
  it('says an unconfirmed answer is unconfirmed', () => {
    const answered = card({
      currentAnswer: {
        id: 'a',
        kind: 'not_affected',
        line: 'only docs',
        by: {},
        actorKind: 'agent',
        at: '2026-01-01',
        unconfirmed: true,
      },
    });
    expect(renderForAgent(result({ outcome: 'note', cards: [answered] }))).toContain(
      'It is unconfirmed',
    );
  });
  it('the pull request card shows the same story lines', () => {
    const reply = toBridgeReply(result());
    expect(reply.cards[0]?.lines).toEqual(cardStoryLines(card()));
    expect(reply.passes).toBe(false);
    expect(toBridgeReply(result({ outcome: 'note' })).passes).toBe(true);
    expect(toBridgeReply(result({ outcome: 'waiting' })).passes).toBe(false);
  });
});
