import { describe, expect, it } from 'vitest';
import type {
  DeploymentEvidence,
  FollowUpFact,
  LifecycleContext,
  SiteFacts,
} from '../../src/core/lifecycle';
import {
  countedAtHealing,
  decideLifecycle,
  evaluateFollowUp,
  evaluateLifecycle,
  hasCode,
} from '../../src/core/lifecycle';

const INSTALLED = '2026-06-01T00:00:00.000Z';
const BEFORE = '2026-01-15T00:00:00.000Z';
const AFTER = '2026-09-15T00:00:00.000Z';

const site = (change: Partial<SiteFacts> = {}): SiteFacts => ({
  hasCodeHost: true,
  hasDeploymentInfo: true,
  installedAt: INSTALLED,
  ...change,
});

const deployed: DeploymentEvidence = {
  kind: 'E1',
  state: 'successful',
  at: AFTER,
  readHow: "Jira's deployment search",
};
const rolledBack: DeploymentEvidence = { ...deployed, state: 'rolled_back' };

const fact = (change: Partial<FollowUpFact> = {}): FollowUpFact => ({
  workItemId: 'w1',
  key: 'OPS-1',
  statusCategory: 'done',
  declined: false,
  doneAt: AFTER,
  codeStatement: 'unknown',
  hasCommits: true,
  ...change,
});

describe('evaluateFollowUp: a follow-up counts when done, and deployed if it has code', () => {
  const cases: Array<[string, Partial<FollowUpFact>, Partial<SiteFacts>, string, boolean]> = [
    ['not started', { statusCategory: 'todo' }, {}, 'not_done', false],
    ['in progress', { statusCategory: 'in_progress' }, {}, 'not_done', false],
    ['declined, even if deployed', { declined: true, evidence: deployed }, {}, 'declined', false],
    ['done with code, no deployment', {}, {}, 'awaiting_deployment', false],
    ['done with code and deployed', { evidence: deployed }, {}, 'deployed', true],
    ['done, deployment rolled back', { evidence: rolledBack }, {}, 'rolled_back', false],
    ['done, owner said no code', { codeStatement: 'no_code' }, {}, 'done_no_code', true],
    [
      'done, no commits name it: still waits for production (Done is not deployed)',
      { hasCommits: false },
      {},
      'awaiting_deployment',
      false,
    ],
    [
      'done, commits unknown: taken to have code',
      { hasCommits: null },
      {},
      'awaiting_deployment',
      false,
    ],
    [
      'done, no code host: taken to have code',
      { hasCommits: false },
      { hasCodeHost: false },
      'awaiting_deployment',
      false,
    ],
    [
      'owner said has code beats search',
      { codeStatement: 'has_code', hasCommits: false },
      {},
      'awaiting_deployment',
      false,
    ],
    [
      'done before install, no pipeline: history',
      { doneAt: BEFORE },
      { hasDeploymentInfo: false },
      'history',
      true,
    ],
    [
      'done after install, no pipeline: still waits',
      { doneAt: AFTER },
      { hasDeploymentInfo: false },
      'awaiting_deployment',
      false,
    ],
    [
      'done before install, with a pipeline: not history',
      { doneAt: BEFORE },
      {},
      'awaiting_deployment',
      false,
    ],
    [
      'done with no date, no pipeline: not history',
      { doneAt: undefined },
      { hasDeploymentInfo: false },
      'awaiting_deployment',
      false,
    ],
    [
      'not done never counts, even deployed',
      { statusCategory: 'in_progress', evidence: deployed },
      {},
      'not_done',
      false,
    ],
  ];
  it.each(cases)('%s', (_label, change, siteChange, verdict, counts) => {
    const evaluation = evaluateFollowUp(fact(change), site(siteChange));
    expect(evaluation.verdict).toBe(verdict);
    expect(evaluation.counts).toBe(counts);
  });

  it('keeps the evidence and the key with the verdict', () => {
    const evaluation = evaluateFollowUp(fact({ evidence: deployed }), site());
    expect(evaluation).toMatchObject({ workItemId: 'w1', key: 'OPS-1', evidence: deployed });
  });
});

describe('hasCode (decision D22): only the owner can say a follow-up has no code', () => {
  it.each([
    ['no_code', true, false],
    ['no_code', false, false],
    ['has_code', false, true],
    ['unknown', false, true],
    ['unknown', true, true],
    ['unknown', null, true],
  ] as const)('statement %s, commits %s: %s', (statement, commits, expected) => {
    expect(hasCode(fact({ codeStatement: statement, hasCommits: commits }))).toBe(expected);
  });
});

const evaluated = (
  id: string,
  change: Partial<FollowUpFact>,
  siteChange: Partial<SiteFacts> = {},
) => evaluateFollowUp(fact({ workItemId: id, key: `OPS-${id}`, ...change }), site(siteChange));

const SHIPPED = evaluated('a', { evidence: deployed });
const OPEN = evaluated('b', { statusCategory: 'in_progress', doneAt: undefined });
const AWAITING = evaluated('c', {});
const ROLLED_BACK = evaluated('a', { evidence: rolledBack });
const DECLINED = evaluated('d', { declined: true });
const HISTORY_AWAITING = evaluated('h', { doneAt: BEFORE });

const context = (change: Partial<LifecycleContext>): LifecycleContext => ({
  current: undefined,
  approved: true,
  installedAt: INSTALLED,
  ...change,
});

describe('decideLifecycle: before healing', () => {
  const cases: Array<[string, Partial<LifecycleContext>, (typeof SHIPPED)[], string]> = [
    ['new and unapproved: proposed', { approved: false }, [OPEN], 'proposed'],
    [
      'unapproved, all shipped, not from the scan: still proposed',
      { approved: false },
      [SHIPPED],
      'proposed',
    ],
    [
      'unapproved, from the scan, all shipped: healed as history',
      { approved: false, fromScan: true },
      [SHIPPED],
      'healed',
    ],
    [
      'unapproved, from the scan, unfinished: proposed',
      { approved: false, fromScan: true },
      [OPEN],
      'proposed',
    ],
    [
      'approved with an unfinished follow-up: open',
      { current: 'proposed' },
      [SHIPPED, OPEN],
      'open',
    ],
    ['approved, every follow-up shipped: healed', { current: 'open' }, [SHIPPED], 'healed'],
    ['approved, one awaiting deployment: open', { current: 'open' }, [SHIPPED, AWAITING], 'open'],
    ['approved, a declined follow-up: open', { current: 'open' }, [DECLINED], 'open'],
    [
      'approved with no follow-ups: nothing promised, history',
      { current: 'proposed' },
      [],
      'healed',
    ],
    ['unapproved with no follow-ups: proposed', { approved: false }, [], 'proposed'],
    ['retired is final', { current: 'retired' }, [OPEN], 'retired'],
    [
      'accepted, review date not reached: accepted',
      { current: 'accepted', acceptanceActive: true },
      [DECLINED],
      'accepted',
    ],
    [
      'accepted, review date passed: open',
      { current: 'accepted', acceptanceActive: false },
      [DECLINED],
      'open',
    ],
    [
      'accepted, work shipped after all: healed',
      { current: 'accepted', acceptanceActive: true },
      [SHIPPED],
      'healed',
    ],
  ];
  it.each(cases)('%s', (_label, change, evaluations, state) => {
    expect(decideLifecycle(context(change), evaluations).state).toBe(state);
  });

  it('says whether the state changed', () => {
    expect(decideLifecycle(context({ current: 'open' }), [OPEN]).changed).toBe(false);
    expect(decideLifecycle(context({ current: 'open' }), [SHIPPED]).changed).toBe(true);
  });
});

describe('decideLifecycle: a healing is not for ever', () => {
  const healed = (change: Partial<LifecycleContext> = {}) =>
    context({ current: 'healed', healedWith: ['a'], ...change });
  const cases: Array<[string, Partial<LifecycleContext>, (typeof SHIPPED)[], string]> = [
    ['nothing changed: stays healed', {}, [SHIPPED], 'healed'],
    ['the deployment was rolled back: open', {}, [ROLLED_BACK], 'open'],
    ['a new unfinished follow-up was linked: open', {}, [SHIPPED, OPEN], 'open'],
    ['a new done follow-up with no deployment was linked: open', {}, [SHIPPED, AWAITING], 'open'],
    [
      'the counted follow-up was reopened: open',
      {},
      [evaluated('a', { statusCategory: 'in_progress' })],
      'open',
    ],
    [
      'the counted follow-up was closed as declined: open',
      {},
      [evaluated('a', { declined: true })],
      'open',
    ],
    [
      'healed from the scan, unapproved, new work linked: proposed',
      { approved: false },
      [SHIPPED, OPEN],
      'proposed',
    ],
    [
      'healed with nothing promised, a follow-up linked later: open',
      { healedWith: [] },
      [OPEN],
      'open',
    ],
    [
      'history done before install, a pipeline arrived later: stays healed',
      { healedWith: [] },
      [HISTORY_AWAITING],
      'healed',
    ],
    [
      'counted at healing, its code now unknown: stays healed',
      { healedWith: ['c'] },
      [AWAITING],
      'healed',
    ],
    [
      'history follow-up reopened as work: open',
      { healedWith: ['h'] },
      [evaluated('h', { statusCategory: 'todo', doneAt: undefined })],
      'open',
    ],
    [
      'history follow-up rolled back: open',
      { healedWith: ['h'] },
      [evaluated('h', { doneAt: BEFORE, evidence: rolledBack })],
      'open',
    ],
    [
      'healing records unreadable, new done-not-deployed work: open',
      { healedWith: undefined },
      [AWAITING],
      'open',
    ],
  ];
  it.each(cases)('%s', (_label, change, evaluations, state) => {
    const result = decideLifecycle(healed(change), evaluations);
    expect(result.state).toBe(state);
    expect(result.changed).toBe(state !== 'healed');
  });
});

describe('evaluateLifecycle: the whole rule in one call', () => {
  it('heals when the only follow-up is deployed', () => {
    const result = evaluateLifecycle({
      ...context({ current: 'open' }),
      followUps: [fact({ evidence: deployed })],
      site: site(),
    });
    expect(result).toMatchObject({ state: 'healed', changed: true });
    expect(result.followUps).toHaveLength(1);
  });
});

describe('evaluateFollowUp: a reopened follow-up waits for a new deployment', () => {
  const REOPENED = '2026-10-01T00:00:00.000Z';
  const LATER = '2026-10-20T00:00:00.000Z';

  it('done again with only the deployment from before the reopening: awaits deployment', () => {
    const result = evaluateFollowUp(
      fact({ doneAt: LATER, reopenedAt: REOPENED, evidence: deployed }),
      site(),
    );
    expect(result).toMatchObject({ verdict: 'awaiting_deployment', counts: false });
    expect(result.evidence).toBeUndefined();
  });

  it('a deployment after the reopening counts', () => {
    const after = { ...deployed, at: LATER };
    const result = evaluateFollowUp(fact({ reopenedAt: REOPENED, evidence: after }), site());
    expect(result).toMatchObject({ verdict: 'deployed', counts: true });
  });

  it('a rollback before the reopening still says rolled back', () => {
    const result = evaluateFollowUp(fact({ reopenedAt: REOPENED, evidence: rolledBack }), site());
    expect(result.verdict).toBe('rolled_back');
  });

  it('a healed sore spot whose follow-up is reopened, then done again, stays open', () => {
    const followUp = { evidence: deployed, reopenedAt: REOPENED };
    const reopened = evaluateLifecycle({
      ...context({ current: 'healed', healedWith: ['w1'] }),
      followUps: [fact({ ...followUp, statusCategory: 'in_progress', doneAt: undefined })],
      site: site(),
    });
    expect(reopened.state).toBe('open');
    const doneAgain = evaluateLifecycle({
      ...context({ current: reopened.state }),
      followUps: [fact({ ...followUp, doneAt: LATER })],
      site: site(),
    });
    expect(doneAgain.state).toBe('open');
    expect(doneAgain.followUps[0]?.verdict).toBe('awaiting_deployment');
  });
});

describe('countedAtHealing: what the healing transition kept', () => {
  it.each([
    [
      'the counted follow-ups',
      {
        followUps: [
          { workItemId: 'a', counts: true },
          { workItemId: 'b', counts: false },
        ],
      },
      ['a'],
    ],
    ['nothing kept', undefined, []],
    ['null', null, []],
    ['no list', { followUps: 'x' }, []],
    [
      'malformed rows',
      { followUps: [null, { counts: true }, { workItemId: 7, counts: true }] },
      [],
    ],
  ])('%s', (_label, evidence, expected) => {
    expect(countedAtHealing(evidence)).toEqual(expected);
  });
});

describe('a follow-up no owner approved', () => {
  const approvedContext: LifecycleContext = { current: 'open', approved: true };
  it('deployed, it does not count, and keeps the sore spot open', () => {
    const evaluation = evaluateFollowUp(fact({ evidence: deployed, approved: false }), site());
    expect(evaluation).toMatchObject({ verdict: 'deployed', counts: false, unapproved: true });
    expect(decideLifecycle(approvedContext, [evaluation]).state).toBe('open');
  });
  it('finished, it does not reopen a healing; unfinished, it does', () => {
    const healed: LifecycleContext = { current: 'healed', approved: true };
    const done = evaluateFollowUp(fact({ evidence: deployed, approved: false }), site());
    const notDone = evaluateFollowUp(fact({ statusCategory: 'todo', approved: false }), site());
    expect(decideLifecycle(healed, [done]).state).toBe('healed');
    expect(decideLifecycle(healed, [notDone]).state).toBe('open');
  });
});

describe('a deployment long before Done does not heal on its own', () => {
  const MARCH = '2026-03-01T00:00:00.000Z';
  const JUNE = '2026-06-01T00:00:00.000Z';
  const early = (at: string, kind: DeploymentEvidence['kind'] = 'E6'): DeploymentEvidence => ({
    kind,
    state: 'successful',
    at,
    readHow: 'GitHub Actions run 1',
    deploymentSeq: 1,
  });
  it("the reviewer's case: a first, partial pull request deployed in March, Done in June", () => {
    const result = evaluateLifecycle({
      current: 'open',
      approved: true,
      installedAt: '2026-01-01T00:00:00.000Z',
      site: site({ installedAt: '2026-01-01T00:00:00.000Z' }),
      followUps: [fact({ doneAt: JUNE, evidence: early(MARCH), approved: true })],
    });
    expect(result.state).toBe('open');
    expect(result.followUps[0]).toMatchObject({
      counts: false,
      verdict: 'awaiting_deployment',
      deployedBeforeDoneDays: 92,
    });
  });
  it('seven days before Done still counts: a deployment, then the ticket closed a week later', () => {
    const evaluation = evaluateFollowUp(
      fact({ doneAt: JUNE, evidence: early('2026-05-25T00:00:00.000Z') }),
      site(),
    );
    expect(evaluation).toMatchObject({ counts: true, verdict: 'deployed' });
    expect(evaluation.deployedBeforeDoneDays).toBeUndefined();
  });
  it('a day more does not', () => {
    const evaluation = evaluateFollowUp(
      fact({ doneAt: JUNE, evidence: early('2026-05-24T23:00:00.000Z') }),
      site(),
    );
    expect(evaluation).toMatchObject({ counts: false, deployedBeforeDoneDays: 7 });
  });
  it('a deployment after Done counts, however long after', () => {
    expect(evaluateFollowUp(fact({ doneAt: MARCH, evidence: early(JUNE) }), site()).counts).toBe(
      true,
    );
  });
  it('a change record (E5) dated by its resolution is held to the same rule', () => {
    const evaluation = evaluateFollowUp(
      fact({ doneAt: JUNE, evidence: early(MARCH, 'E5') }),
      site(),
    );
    expect(evaluation).toMatchObject({
      counts: false,
      verdict: 'awaiting_deployment',
      deployedBeforeDoneDays: 92,
    });
  });
  it('a change record Jira gives no date for heals nothing alone, and is never history', () => {
    const undated: DeploymentEvidence = { ...early(JUNE, 'E5'), state: 'unclear' };
    for (const where of [site(), site({ hasDeploymentInfo: false, installedAt: AFTER })]) {
      const evaluation = evaluateFollowUp(fact({ doneAt: MARCH, evidence: undated }), where);
      expect(evaluation).toMatchObject({ counts: false, verdict: 'awaiting_deployment' });
    }
  });
  it("the owner's confirmation that it is live (E4) counts whenever it was given", () => {
    expect(
      evaluateFollowUp(fact({ doneAt: JUNE, evidence: early(MARCH, 'E4') }), site()).counts,
    ).toBe(true);
  });
});

describe('a sore spot spanning several repositories heals only when its owner confirms', () => {
  const spans = { spansRepositories: true };
  const reported = (kind: DeploymentEvidence['kind']): DeploymentEvidence => ({
    ...deployed,
    kind,
  });

  it.each(['E1', 'E2', 'E3', 'E5', 'E6'] as const)(
    'a deployment record (%s) heals nothing alone: it waits for the owner',
    (kind) => {
      const evaluation = evaluateFollowUp(fact({ ...spans, evidence: reported(kind) }), site());
      expect(evaluation).toMatchObject({
        counts: false,
        verdict: 'awaiting_deployment',
        spansRepositories: true,
      });
    },
  );

  it('the owner’s confirmation (E4) heals it', () => {
    const evaluation = evaluateFollowUp(fact({ ...spans, evidence: reported('E4') }), site());
    expect(evaluation).toMatchObject({ counts: true, verdict: 'deployed' });
  });

  it('a rollback from any of its repositories still reopens it', () => {
    const result = evaluateLifecycle({
      current: 'healed',
      approved: true,
      healedWith: ['w1'],
      installedAt: INSTALLED,
      followUps: [fact({ ...spans, evidence: { ...rolledBack, kind: 'E6' } })],
      site: site(),
    });
    expect(result.state).toBe('open');
  });

  it('no code: it counts as before', () => {
    expect(evaluateFollowUp(fact({ ...spans, codeStatement: 'no_code' }), site()).counts).toBe(
      true,
    );
  });

  it('one repository: a pipeline report heals as before', () => {
    expect(evaluateFollowUp(fact({ evidence: reported('E6') }), site()).counts).toBe(true);
  });
});
