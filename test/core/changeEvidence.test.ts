/**
 * Evidence E5, from change records, through the lifecycle rule: a finished change to
 * production heals; one that reached only Test or Staging does not, however old the work.
 */
import { describe, expect, it } from 'vitest';
import type { ReadChange } from '../../src/core/changeRecords';
import { changeVerdict, readChange, recordsChangeEvidence } from '../../src/core/changeRecords';
import type { DeploymentEvidence, FollowUpFact, SiteFacts } from '../../src/core/lifecycle';
import { evaluateFollowUp, evaluateLifecycle } from '../../src/core/lifecycle';
import { changeVerdictWords, evidenceLine } from '../../src/shared/evidenceWords';

const INSTALLED = '2026-06-01T00:00:00.000Z';
const BEFORE = '2025-11-15T00:00:00.000Z';
const AFTER = '2026-09-15T00:00:00.000Z';

/** A demo site: Jira Service Management with no pipeline reporting to Jira. */
const SITE: SiteFacts = { hasCodeHost: false, hasDeploymentInfo: false, installedAt: INSTALLED };

const change = (key: string, environment: string, number: number): ReadChange =>
  readChange({
    id: key.replace(/\D/g, ''),
    key,
    summary: `Deployment ${number} for "acme/billing: branches:master" to ${environment}`,
    statusCategory: 'done',
    resolved: true,
    resolution: 'Done',
    madeBy: 'app',
    editedByPerson: false,
  }) as ReadChange;

/** The follow-up's one sore spot names the Billing repository. */
const BILLING = [[{ repository: 'acme/billing', status: 'approved' }]];

/** What deploymentChanges.ts records for a verdict, as the rule reads it. */
function e5(changes: ReadChange[]): DeploymentEvidence {
  const verdict = changeVerdict(changes, BILLING);
  if (!verdict || verdict.state === 'unclear') throw new Error('no verdict');
  return {
    kind: 'E5',
    state: verdict.state,
    at: AFTER,
    readHow: changeVerdictWords(verdict.change, verdict.state),
  };
}

const fact = (change: Partial<FollowUpFact> = {}): FollowUpFact => ({
  workItemId: 'w1',
  key: 'PLAT-12',
  statusCategory: 'done',
  declined: false,
  doneAt: AFTER,
  codeStatement: 'unknown',
  hasCommits: null,
  ...change,
});

const TEST_ONLY = e5([change('ITO-179', 'Test', 13)]);
const PRODUCTION = e5([change('ITO-179', 'Test', 13), change('ITO-181', 'Production', 14)]);
const STAGING_ONLY = e5([change('ITO-180', 'Staging', 13)]);

describe('E5 through the lifecycle rule', () => {
  const cases: Array<[string, Partial<FollowUpFact>, string, boolean]> = [
    ['a finished change to production: deployed', { evidence: PRODUCTION }, 'deployed', true],
    [
      'Test only: done in Jira is not healed',
      { evidence: TEST_ONLY },
      'awaiting_deployment',
      false,
    ],
    ['Staging only: not healed', { evidence: STAGING_ONLY }, 'awaiting_deployment', false],
    [
      'Test only, done before the install: not history, because a record says where it is',
      { evidence: TEST_ONLY, doneAt: BEFORE },
      'awaiting_deployment',
      false,
    ],
    [
      'no change record, done before the install: history, as before',
      { doneAt: BEFORE },
      'history',
      true,
    ],
    [
      'production, done before the install: deployed, with the record named',
      { evidence: PRODUCTION, doneAt: BEFORE },
      'deployed',
      true,
    ],
    [
      'production, but the work item is not done: not done',
      { evidence: PRODUCTION, statusCategory: 'in_progress' },
      'not_done',
      false,
    ],
    [
      'production, but declined: never counts',
      { evidence: PRODUCTION, declined: true },
      'declined',
      false,
    ],
    [
      'the owner said no code: Test only does not matter',
      { evidence: TEST_ONLY, codeStatement: 'no_code' },
      'done_no_code',
      true,
    ],
  ];

  it.each(cases)('%s', (_label, change, verdict, counts) => {
    const evaluation = evaluateFollowUp(fact(change), SITE);
    expect(evaluation.verdict).toBe(verdict);
    expect(evaluation.counts).toBe(counts);
  });

  it('a Test-only deployment does not heal the sore spot', () => {
    const result = evaluateLifecycle({
      current: 'open',
      approved: true,
      installedAt: INSTALLED,
      followUps: [fact({ evidence: TEST_ONLY })],
      site: SITE,
    });
    expect(result).toMatchObject({ state: 'open', changed: false });
  });

  it('nor brings an old incident straight to healed from the scan', () => {
    const result = evaluateLifecycle({
      current: undefined,
      approved: false,
      fromScan: true,
      installedAt: INSTALLED,
      followUps: [fact({ evidence: TEST_ONLY, doneAt: BEFORE })],
      site: SITE,
    });
    expect(result.state).toBe('proposed');
  });

  it('a finished change to production heals it, and says which evidence it rests on', () => {
    const result = evaluateLifecycle({
      current: 'open',
      approved: true,
      installedAt: INSTALLED,
      followUps: [fact({ evidence: PRODUCTION })],
      site: SITE,
    });
    expect(result.state).toBe('healed');
    expect(result.followUps[0]?.evidence?.kind).toBe('E5');
    expect(evidenceLine(result.followUps[0]!)).toBe(
      'Deployed to Production by change ITO-181 (Deployment 14 of acme/billing:master)',
    );
  });

  it('an earlier healing is kept when a later reading finds only Test', () => {
    const result = evaluateLifecycle({
      current: 'healed',
      approved: true,
      installedAt: INSTALLED,
      healedWith: ['w1'],
      followUps: [fact({ evidence: TEST_ONLY })],
      site: SITE,
    });
    expect(result.state).toBe('healed');
  });
});

describe('E5 precedence, from reading to verdict', () => {
  const pipeline: DeploymentEvidence = {
    kind: 'E1',
    state: 'rolled_back',
    at: AFTER,
    readHow: 'Jira’s search found that the production deployment was rolled back.',
  };

  it('a rollback Jira’s deployment search saw is not overwritten by a change record', () => {
    const verdict = changeVerdict([change('ITO-181', 'Production', 14)], BILLING);
    expect(recordsChangeEvidence(pipeline, verdict)).toBe(false);
    expect(evaluateFollowUp(fact({ evidence: pipeline }), SITE).verdict).toBe('rolled_back');
  });

  it('Test, then production: the newer reading is recorded and heals', () => {
    const held = { kind: 'E5', state: 'elsewhere', deploymentSeq: 179 };
    const verdict = changeVerdict(
      [change('ITO-179', 'Test', 13), change('ITO-181', 'Production', 14)],
      BILLING,
    );
    expect(recordsChangeEvidence(held, verdict)).toBe(true);
    expect(evaluateFollowUp(fact({ evidence: PRODUCTION }), SITE).counts).toBe(true);
  });
});

describe('E5 in words', () => {
  it('says how far a Test-only deployment got', () => {
    const evaluation = evaluateFollowUp(fact({ evidence: TEST_ONLY }), SITE);
    expect(evidenceLine(evaluation)).toBe('Deployed to Test by ITO-179; not yet to Production');
  });

  it('keeps the old words for a follow-up with no change record', () => {
    const evaluation = evaluateFollowUp(fact(), { ...SITE, hasDeploymentInfo: true });
    expect(evidenceLine(evaluation)).toBe('done · not yet deployed to production');
  });
});

describe('the words for a deployment long before Done', () => {
  it('says how long before, and who confirms', () => {
    const evaluation = {
      verdict: 'awaiting_deployment' as const,
      doneAt: '2026-06-01T00:00:00.000Z',
      deployedBeforeDoneDays: 92,
      evidence: {
        kind: 'E6' as const,
        state: 'successful' as const,
        at: '2026-03-01T00:00:00.000Z',
        readHow: 'GitHub Actions run 1',
      },
    };
    expect(evidenceLine(evaluation)).toBe(
      'Its last production deployment was 92 days before it was marked Done; its owner confirms the fix is live.',
    );
  });
});

describe('a pipeline’s partial report in words', () => {
  it('says what it still waits for', () => {
    const readHow =
      'Reported by GitHub Actions, acme/app workflow Deploy run 42; another repository its sore spot names has not reported, so it heals nothing yet';
    const evaluation = evaluateFollowUp(
      fact({ evidence: { kind: 'E6', state: 'unclear', at: AFTER, readHow } }),
      { ...SITE, hasDeploymentInfo: true },
    );
    expect(evaluation.counts).toBe(false);
    expect(evidenceLine(evaluation)).toBe(readHow);
  });
});
