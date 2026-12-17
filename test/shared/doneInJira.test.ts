import { describe, expect, it } from 'vitest';
import { renderForAgent } from '../../src/shared/agentText';
import { followUpAge } from '../../src/shared/format';
import { shippedLine } from '../../src/shared/verdictWords';
import type { HealingOutcome } from '../../src/shared/views/healing';
import type { CardView, CheckResult, FollowUpLine } from '../../src/shared/views/card';

const line = (change: Partial<FollowUpLine> = {}): FollowUpLine => ({
  id: 'f',
  key: 'OPS-1',
  title: 'Idempotency keys',
  done: false,
  declined: false,
  ageDays: 40,
  runInto: 3,
  waiting: 1,
  ...change,
});

const result = (stillOpen: FollowUpLine): CheckResult => ({
  outcome: 'answer_needed',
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
      story: {
        incident: {
          id: 'i',
          key: 'INC-7',
          title: 'Bills sent twice',
          occurredAt: '2026-03-02T10:00:00.000Z',
        },
        whatHappened: 'A retry charged twice',
        watchFor: 'Do not add retries',
        stillOpen: [stillOpen],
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

describe('a follow-up done in Jira and not yet deployed', () => {
  it('is said to be done in Jira, not deployed, and still keeps its sore spot open', () => {
    const text = renderForAgent(result(line({ doneInJira: true })));
    expect(text).toContain(
      'Still open: OPS-1 Idempotency keys, done in Jira but not yet deployed to production',
    );
    expect(text).not.toContain('open 40 days');
  });
  it('an unfinished follow-up still gives its age', () => {
    expect(renderForAgent(result(line()))).toContain(
      'Still open: OPS-1 Idempotency keys, open 40 days',
    );
  });
  it('the age words on a card and panel say the same', () => {
    expect(followUpAge({ ageDays: 40 })).toBe('Open 40 days');
    expect(followUpAge({ ageDays: 40, doneInJira: true })).toBe('Done in Jira, not yet deployed');
  });
});

describe('a deployed follow-up says what its deployment did', () => {
  const incident = (key: string) => ({ key, title: key }) as HealingOutcome['healed'][number];
  const outcome = (change: Partial<HealingOutcome>): HealingOutcome => ({
    healed: [],
    stillOpen: [],
    notYetReviewed: [],
    toldToGoAhead: [],
    stopgaps: [],
    ...change,
  });

  it('says its sore spot healed when every sore spot it follows up healed', () => {
    expect(shippedLine(outcome({ healed: [incident('INC-1')] }))).toBe(
      'Deployed to production. Its sore spot healed.',
    );
    expect(shippedLine(outcome({ healed: [incident('INC-1'), incident('INC-2')] }))).toBe(
      'Deployed to production. Its 2 sore spots healed.',
    );
  });

  it('says another follow-up is still open, even when one sore spot healed', () => {
    const shared = outcome({ healed: [incident('INC-1')], stillOpen: [incident('INC-2')] });
    expect(shippedLine(shared)).toBe(
      'Deployed to production. Another follow-up of this incident is still open.',
    );
  });

  it('says only "deployed" when it cannot tell more', () => {
    expect(shippedLine(undefined)).toBe('Deployed to production.');
    expect(shippedLine(outcome({}))).toBe('Deployed to production.');
  });
});
