import { describe, expect, it } from 'vitest';
import { cardStoryLines, renderForAgent } from '../../src/shared/agentText';
import { toBridgeReply } from '../../src/shared/bridge/reply';
import { showDatesIn } from '../../src/shared/format';
import { HEALED, healedNoteLine, shippedWords } from '../../src/shared/healingWords';
import type { CardView, CheckResult, HealedNote } from '../../src/shared/views/card';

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

const STOPGAP =
  'The guard in services/checkout/payment_retry.py that refuses a second charge for the same basket within ten minutes.';

const healedNote = (change: Partial<NonNullable<HealedNote['story']>> = {}): HealedNote => ({
  soreSpotId: 'h1',
  form: 'full',
  team: 'Payments team',
  story: {
    incident: {
      key: 'FERN-3',
      title: 'Customers charged twice at checkout',
      occurredAt: '2026-07-01T10:00:00.000Z',
    },
    healedAt: '2026-12-16T09:30:00.000Z',
    shipped: [
      shippedWords('FERN-15', {
        verdict: 'deployed',
        evidence: {
          kind: 'E3',
          state: 'successful',
          at: '2026-12-16T09:30:00.000Z',
          readHow: 'Deployment recorded by hand',
          by: { name: 'Ana Ruiz' },
        },
      }),
    ],
    stopgap: STOPGAP,
    cleanup: { id: 'c', key: 'FERN-31', title: 'Remove the stopgap left by FERN-3' },
    ...change,
  },
});

describe('renderForAgent: a sore spot that healed here', () => {
  showDatesIn('UTC');
  const healedHere = (notes: HealedNote[]) =>
    renderForAgent(result({ outcome: 'nothing', cards: [], healed: notes }));

  it('gives the healing, the record it rests on, the stopgap and the cleanup task', () => {
    expect(healedHere([healedNote()])).toBe(
      [
        'Result: nothing open here.',
        `Healed: FERN-3 (Customers charged twice at checkout) healed on 16 December 2026, when FERN-15 was deployed to production (recorded by hand by Ana Ruiz). Its stopgap is no longer the only protection and may be removed: ${STOPGAP} Cleanup task: FERN-31. No answer is asked for it.`,
        'No recorded incident has left an open sore spot here. This does not mean the code is safe.',
      ].join('\n'),
    );
  });

  it('never says the code is safe, and asks nothing', () => {
    const text = healedHere([healedNote({ stopgap: undefined, cleanup: undefined })]);
    expect(text).toContain('This does not mean the code is safe.');
    expect(text).toContain('No answer is asked for it.');
    expect(text).not.toContain('stopgap');
    expect(text).not.toContain('Cleanup task');
  });

  it('a restricted healing names the team and nothing of the incident', () => {
    const text = healedHere([{ soreSpotId: 'h1', form: 'restricted', team: 'Payments team' }]);
    expect(text).toContain(`Healed: ${HEALED.restricted} Ask: Payments team.`);
    expect(text).not.toContain('FERN-3');
    expect(text).not.toContain('payment_retry');
  });

  it('follows the cards when another sore spot here is still open', () => {
    const text = renderForAgent(result({ healed: [healedNote()] }));
    expect(text.split('\n')[0]).toBe('Result: answer needed.');
    expect(text.indexOf('Still open: OPS-1')).toBeLessThan(text.indexOf('Healed: FERN-3'));
    expect(text).not.toContain(HEALED.nothingOpen);
  });

  it('without a healing, the result is unchanged', () => {
    expect(healedHere([])).toBe(renderForAgent(result({ outcome: 'nothing', cards: [] })));
  });

  it('a person on Check a change reads the same line', () => {
    expect(healedHere([healedNote()])).toContain(healedNoteLine(healedNote()));
  });
});

describe('shippedWords: how each follow-up counted, and what record says so', () => {
  const at = '2026-12-16T09:30:00.000Z';
  it('says each kind of record in its own words', () => {
    const deployed = (evidence: object) =>
      shippedWords('FERN-15', {
        verdict: 'deployed',
        evidence: { state: 'successful', at, readHow: '', ...evidence } as never,
      });
    expect(deployed({ kind: 'E2' })).toBe(
      'FERN-15 was deployed to production (seen in the Teamwork Graph)',
    );
    expect(deployed({ kind: 'E4', by: { name: 'Sam Lee' } })).toBe(
      'FERN-15 was confirmed live by Sam Lee',
    );
    expect(
      deployed({
        kind: 'E5',
        readHow: 'Deployed to Production by change ITO-181 (Deployment 14 of Billing:master)',
      }),
    ).toBe(
      'FERN-15 was deployed to Production by change ITO-181 (Deployment 14 of Billing:master)',
    );
    expect(
      deployed({
        kind: 'E1',
        readHow: 'Jira’s search found a successful deployment to production for this work item.',
      }),
    ).toBe(
      'FERN-15 was deployed to production (Jira’s search found a successful deployment to production for this work item)',
    );
  });
  it('says work with no code, and work from before the install, plainly', () => {
    expect(shippedWords('FERN-16', { verdict: 'done_no_code' })).toBe(
      'FERN-16 was done, with no code to deploy',
    );
    expect(shippedWords('FERN-17', { verdict: 'history' })).toBe(
      'FERN-17 was done before Sore Spot was installed (deployment not checked)',
    );
  });
  it('joins several follow-ups in one sentence', () => {
    const line = healedNoteLine(
      healedNote({
        shipped: ['FERN-15 was deployed to production', 'FERN-16 was done, with no code to deploy'],
      }),
    );
    expect(line).toContain(
      'when FERN-15 was deployed to production and FERN-16 was done, with no code to deploy.',
    );
  });
});
