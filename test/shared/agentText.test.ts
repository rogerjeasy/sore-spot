import { describe, expect, it } from 'vitest';
import { cardStoryLines, renderForAgent } from '../../src/shared/agentText';
import { toBridgeReply } from '../../src/shared/bridge/reply';
import { showDatesIn } from '../../src/shared/format';
import {
  HEALED,
  healedNoteLine,
  SAMPLE_DEPLOYMENT,
  shippedWords,
} from '../../src/shared/healingWords';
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

const ref = { id: 'w', key: 'PAY-9', title: 'Tidy the charge code' };

const result = (change: Partial<CheckResult> = {}): CheckResult => ({
  outcome: 'answer_needed',
  cards: [card()],
  moreCount: 0,
  rehearsal: false,
  matchedByPathOnly: false,
  ...change,
});

describe('renderForAgent: a repository named without its owner', () => {
  it('says every owner’s repository of that name was matched, and how to narrow it', () => {
    const text = renderForAgent(result({ ambiguousRepository: true }));
    expect(text).toContain('Name the repository as owner/name to narrow this.');
    expect(renderForAgent(result())).not.toContain('owner/name');
  });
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
    expect(text.split('\n')[0]).toBe(
      'Result: answer needed. 1 sore spot below asks for an answer from this change.',
    );
    expect(text).toContain('--- sore spot id: s1');
    expect(text).toContain('INC-7');
    expect(text).toContain('Watch for: Do not add retries.');
    expect(text).toContain('Still open: OPS-1 Idempotency keys');
    expect(text).toContain('Answer with one of: not affected, plan changed, waiting.');
  });
  it('says a follow-up’s age as every screen does: "open 2 years", not "open 786 days"', () => {
    const base = card();
    const old = card({
      story: {
        ...base.story!,
        stillOpen: base.story!.stillOpen.map((line) => ({ ...line, ageDays: 786 })),
      },
    });
    expect(renderForAgent(result({ cards: [old] }))).toContain(
      'Still open: OPS-1 Idempotency keys, open 2 years,',
    );
    expect(renderForAgent(result())).toContain('Still open: OPS-1 Idempotency keys, open 40 days,');
  });
  it('tells an agent to stop at hands off, whatever answer exists', () => {
    const text = renderForAgent(
      result({ outcome: 'hands_off', cards: [card({ asked: 'person_only' })] }),
    );
    expect(text).toContain('Stop.');
    expect(text).toContain('Do not edit this code.');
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
    const text = renderForAgent(
      result({ outcome: 'answer_needed', cards: [answered], workItem: ref }),
    );
    expect(text.split('\n')[0]).toBe(
      'Result: waiting for a person to confirm. The answer is given. A person confirms the answers on PAY-9 in Jira, all at once, before this change merges.',
    );
    expect(text).toContain('Not confirmed yet.');
    expect(text.match(/confirms the answers on PAY-9/g)).toHaveLength(1);
    expect(toBridgeReply(result({ cards: [answered], workItem: ref })).summary).toBe(
      'Sore Spot: waiting for a person to confirm the answers on PAY-9 in Jira.',
    );
  });
  it('says once, not per card, where a person confirms two answers on one work item', () => {
    const unconfirmedAnswer = (id: string) => ({
      id,
      kind: 'not_affected' as const,
      line: 'comments only',
      by: {},
      actorKind: 'agent' as const,
      at: '2026-01-01',
      unconfirmed: true,
    });
    const two = [
      card({ soreSpotId: 's1', currentAnswer: unconfirmedAnswer('a1') }),
      card({ soreSpotId: 's2', currentAnswer: unconfirmedAnswer('a2') }),
    ];
    const waiting = renderForAgent(result({ cards: two, workItem: ref }));
    expect(waiting.split('\n')[0]).toBe(
      'Result: waiting for a person to confirm. Every answer is given. A person confirms the answers on PAY-9 in Jira, all at once, before this change merges.',
    );
    expect(waiting.match(/confirms the answers on PAY-9/g)).toHaveLength(1);
    expect(waiting.match(/Not confirmed yet\./g)).toHaveLength(2);
    const oneLeft = renderForAgent(result({ cards: [two[0] as CardView, card()], workItem: ref }));
    expect(oneLeft.split('\n')[0]).toMatch(/^Result: answer needed\./);
    expect(oneLeft.match(/confirms the answers on PAY-9/g)).toHaveLength(1);
  });
  it('a confirmed answer crosses the bridge with its day, and without the name', () => {
    const confirmed = card({
      currentAnswer: {
        id: 'a',
        kind: 'not_affected',
        line: 'only docs',
        by: {},
        actorKind: 'agent',
        at: '2026-01-01',
        unconfirmed: false,
        confirmedBy: { accountId: 'acc-1', name: 'Dana Ruiz' },
        confirmedAt: '2026-01-02T10:00:00.000Z',
      },
    });
    const answer = toBridgeReply(result({ outcome: 'note', cards: [confirmed] })).cards[0]?.answer;
    expect(answer).toEqual({
      kind: 'not_affected',
      line: 'only docs',
      unconfirmed: false,
      confirmedOn: '2 January 2026, 10:00 UTC',
    });
    expect(JSON.stringify(answer)).not.toContain('Dana');
  });
  it('no person is named on the pull request: an owner and an accepted risk lose their names', () => {
    const base = card();
    const named = card({
      story: {
        ...base.story!,
        accepted: { until: '2026-05-01', by: { accountId: 'acc-2', name: 'Lee Park' } },
        stillOpen: base.story!.stillOpen.map((line) => ({
          ...line,
          owner: { accountId: 'acc-3', name: 'Sam Ortiz' },
        })),
      },
    });
    const lines = toBridgeReply(result({ cards: [named] })).cards[0]?.lines ?? [];
    expect(lines.join('\n')).not.toMatch(/Lee|Park|Sam|Ortiz/);
    expect(lines).toContain(
      'Risk accepted: A person accepted the risk until 1 May 2026. Nothing is asked until then; on that date the sore spot opens again.',
    );
    expect(lines.find((line) => line.startsWith('Still open: OPS-1'))).toContain(
      ', has an owner. ',
    );
    expect(cardStoryLines(named).join('\n')).toContain('Sam Ortiz');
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
    expect(text.split('\n')[0]).toMatch(/^Result: answer needed\. /);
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
  const how = (key: string, counted: Parameters<typeof shippedWords>[1]) =>
    shippedWords(key, counted).how;
  it('says each kind of record in its own words', () => {
    const deployed = (evidence: object) =>
      how('FERN-15', {
        verdict: 'deployed',
        evidence: { state: 'successful', at, readHow: '', ...evidence } as never,
      });
    expect(deployed({ kind: 'E2' })).toBe('deployed to production (seen in the Teamwork Graph)');
    expect(deployed({ kind: 'E4', by: { name: 'Sam Lee' } })).toBe('confirmed live by Sam Lee');
    expect(
      deployed({
        kind: 'E5',
        readHow: 'Deployed to Production by change ITO-181 (Deployment 14 of Billing:master)',
      }),
    ).toBe('deployed to Production by change ITO-181 (Deployment 14 of Billing:master)');
    expect(
      deployed({
        kind: 'E1',
        readHow: 'Jira’s search found a successful deployment to production for this work item.',
      }),
    ).toBe(
      'deployed to production (Jira’s search found a successful deployment to production for this work item)',
    );
    expect(deployed({ kind: 'E1', readHow: SAMPLE_DEPLOYMENT })).toBe(
      'deployed to production (sample data)',
    );
  });
  it('says work with no code, and work from before the install, plainly', () => {
    expect(how('FERN-16', { verdict: 'done_no_code' })).toBe('done with no code to deploy');
    expect(how('FERN-17', { verdict: 'history' })).toBe(
      'done before Sore Spot was installed (deployment not checked)',
    );
  });
  it('dates each follow-up by its deployment, or by the day it was done', () => {
    const evidence = { kind: 'E1', state: 'successful', at, readHow: '' } as const;
    expect(shippedWords('FERN-15', { verdict: 'deployed', evidence }).at).toBe(at);
    expect(shippedWords('FERN-16', { verdict: 'done_no_code', doneAt: at }).at).toBe(at);
  });
});

describe('healedNoteLine: several follow-ups', () => {
  showDatesIn('UTC');
  const shipped = [
    { key: 'FERN-16', how: 'deployed to production (sample data)' },
    { key: 'FERN-17', how: 'done with no code to deploy' },
    { key: 'FERN-15', how: 'deployed to production (recorded by hand by Ana Ruiz)' },
  ];

  it('leads with the last follow-up, then names the earlier ones one to a clause', () => {
    const line = healedNoteLine(healedNote({ shipped }));
    expect(line).toBe(
      `Healed: FERN-3 (Customers charged twice at checkout) healed on 16 December 2026, when its last follow-up, FERN-15, was deployed to production (recorded by hand by Ana Ruiz). Its other follow-ups were finished earlier: FERN-16, deployed to production (sample data); FERN-17, done with no code to deploy. Its stopgap is no longer the only protection and may be removed: ${STOPGAP} Cleanup task: FERN-31. No answer is asked for it.`,
    );
  });

  it('two follow-ups: one earlier clause, no semicolon', () => {
    const line = healedNoteLine(healedNote({ shipped: shipped.slice(1) }));
    expect(line).toContain(
      'when its last follow-up, FERN-15, was deployed to production (recorded by hand by Ana Ruiz). Its other follow-ups were finished earlier: FERN-17, done with no code to deploy.',
    );
    expect(line).not.toContain(';');
  });

  it('no follow-up on record: only the day it healed', () => {
    const line = healedNoteLine(healedNote({ shipped: [] }));
    expect(line).toContain('healed on 16 December 2026. Its stopgap');
  });
});

describe('the follow-up’s own change, at a level that asks', () => {
  it('asks for an answer, and names the quick one', () => {
    const text = renderForAgent(
      result({ cards: [card({ cure: true })], cureFor: [ref], curedSoreSpots: ['s1'] }),
    );
    expect(text).toContain('Answer follow-up fix if this change is that fix');
    expect(text).not.toContain('Nothing is asked');
  });
});
