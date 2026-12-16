import { describe, expect, it } from 'vitest';
import { renderForAgent } from '../../src/shared/agentText';
import { followUpAge } from '../../src/shared/format';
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
