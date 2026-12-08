import { describe, expect, it } from 'vitest';
import type { ChangeRecordFact, HeldEvidence, ReadChange } from '../../src/core/changeRecords';
import {
  changeSeq,
  changeVerdict,
  environmentKindOf,
  isDeploymentsLink,
  parseDeploymentChange,
  readChange,
  recordsChangeEvidence,
  repositoryPlaces,
} from '../../src/core/changeRecords';

describe('parseDeploymentChange: the summary Jira Service Management writes', () => {
  const cases: Array<[string, string, Record<string, unknown> | undefined]> = [
    [
      'a branch pipeline to Test',
      'Deployment 14 for "OnlineSales: branches:master" to Test',
      {
        number: 14,
        repository: 'OnlineSales',
        trigger: 'branches:master',
        pipeline: 'OnlineSales:master',
        environment: 'Test',
        environmentKind: 'test',
      },
    ],
    [
      'a branch pipeline to Production',
      'Deployment 3 for "Billing: branches:master" to Production',
      {
        number: 3,
        repository: 'Billing',
        pipeline: 'Billing:master',
        environmentKind: 'production',
      },
    ],
    [
      'a pull request pipeline',
      'Deployment 7 for "Billing: pullrequests:**" to Staging',
      {
        repository: 'Billing',
        trigger: 'pullrequests:**',
        pipeline: 'Billing:pullrequests:**',
        environment: 'Staging',
        environmentKind: 'staging',
      },
    ],
    [
      'odd spacing everywhere',
      '  Deployment   21  for  "  Mobile :  branches : master "   to   Production  ',
      { number: 21, repository: 'Mobile', pipeline: 'Mobile:master', environment: 'Production' },
    ],
    [
      'curly quotes',
      'Deployment 5 for “Mobile: branches:master” to Test',
      { repository: 'Mobile', environmentKind: 'test' },
    ],
    [
      'single quotes',
      "Deployment 5 for 'Mobile: branches:release/2.1' to Test",
      { pipeline: 'Mobile:release/2.1' },
    ],
    [
      'no quotes at all',
      'Deployment 9 for Billing: branches:master to prod',
      { repository: 'Billing', environment: 'prod', environmentKind: 'production' },
    ],
    [
      'lower case, with a number sign and a full stop',
      'deployment #2 for "billing: branches:main" to production.',
      { number: 2, pipeline: 'billing:main', environment: 'production' },
    ],
    [
      'a pipeline with no trigger',
      'Deployment 4 for "Billing" to Production',
      { repository: 'Billing', trigger: undefined, pipeline: 'Billing' },
    ],
    ['an ordinary change', 'Upgrade the database to Postgres 16', undefined],
    ['a deployment with no number', 'Deployment for "Billing: branches:master" to Test', undefined],
    ['no environment', 'Deployment 14 for "Billing: branches:master"', undefined],
    ['an empty summary', '', undefined],
    ['a deployment with an empty pipeline', 'Deployment 14 for "" to Test', undefined],
  ];

  it.each(cases)('%s', (_name, summary, expected) => {
    const parsed = parseDeploymentChange(summary);
    if (expected === undefined) expect(parsed).toBeUndefined();
    else expect(parsed).toMatchObject(expected);
  });
});

describe('parseDeploymentChange: the description, when the summary says nothing', () => {
  const cases: Array<[string, string, string | undefined, Record<string, unknown> | undefined]> = [
    [
      'on one line',
      'Ship it',
      'Pipeline: OnlineSales: branches:master Environment: Test',
      { repository: 'OnlineSales', pipeline: 'OnlineSales:master', environmentKind: 'test' },
    ],
    [
      'on two lines, with prose after',
      'Ship it',
      'Pipeline: Billing: branches:master\nEnvironment: Production\nRolled out by the pipeline.',
      { repository: 'Billing', environment: 'Production', environmentKind: 'production' },
    ],
    ['no description', 'Ship it', undefined, undefined],
    ['a description of something else', 'Ship it', 'Restart the cache nightly.', undefined],
  ];

  it.each(cases)('%s', (_name, summary, description, expected) => {
    const parsed = parseDeploymentChange(summary, description);
    if (expected === undefined) expect(parsed).toBeUndefined();
    else expect(parsed).toMatchObject(expected);
  });

  it('prefers the summary when both read', () => {
    const parsed = parseDeploymentChange(
      'Deployment 14 for "Billing: branches:master" to Test',
      'Pipeline: Billing: branches:master Environment: Production',
    );
    expect(parsed?.environmentKind).toBe('test');
  });
});

describe('environmentKindOf: only production is production', () => {
  const cases: Array<[string, string]> = [
    ['Production', 'production'],
    ['production', 'production'],
    ['PROD', 'production'],
    ['prod-eu', 'production'],
    ['Production EU', 'production'],
    ['Pre-production', 'staging'],
    ['preprod', 'staging'],
    ['Non-production', 'other'],
    ['Staging', 'staging'],
    ['stage', 'staging'],
    ['Test', 'test'],
    ['QA', 'test'],
    ['Development', 'other'],
    ['Producer sandbox', 'other'],
  ];

  it.each(cases)('%s → %s', (name, kind) => {
    expect(environmentKindOf(name)).toBe(kind);
  });
});

describe('isDeploymentsLink: the link type is matched by name, any case', () => {
  it.each([
    ['Deployments', true],
    ['deployments', true],
    [' DEPLOYMENTS ', true],
    ['Deployment', true],
    ['Blocks', false],
    ['Relates', false],
    ['Deployments (old)', false],
  ])('%s', (name, expected) => {
    expect(isDeploymentsLink(name as string)).toBe(expected);
  });
});

const record = (key: string, summary: string, change: Partial<ChangeRecordFact> = {}) =>
  readChange({
    id: key.replace(/\D/g, ''),
    key,
    summary,
    statusCategory: 'done',
    resolved: true,
    ...change,
  }) as ReadChange;

const TEST = record('ITO-179', 'Deployment 13 for "Billing: branches:master" to Test');
const STAGING = record('ITO-180', 'Deployment 13 for "Billing: branches:master" to Staging');
const PRODUCTION = record('ITO-181', 'Deployment 14 for "Billing: branches:master" to Production');
const PRODUCTION_OPEN = record(
  'ITO-182',
  'Deployment 15 for "Billing: branches:master" to Production',
  { statusCategory: 'in_progress', resolved: false },
);

describe('changeVerdict: a finished change to production is live; anything else says how far', () => {
  const cases: Array<[string, ReadChange[], string | undefined, string | undefined]> = [
    ['nothing linked', [], undefined, undefined],
    ['a finished change to production', [PRODUCTION], 'successful', 'ITO-181'],
    ['a finished change to Test only', [TEST], 'elsewhere', 'ITO-179'],
    ['Test and Staging: the nearest is said', [TEST, STAGING], 'elsewhere', 'ITO-180'],
    ['Test, then production', [TEST, PRODUCTION], 'successful', 'ITO-181'],
    [
      'production not finished: Test is as far as it got',
      [TEST, PRODUCTION_OPEN],
      'elsewhere',
      'ITO-179',
    ],
    ['only an unfinished change', [PRODUCTION_OPEN], undefined, undefined],
    [
      'resolved, though the status is not done',
      [{ ...PRODUCTION_OPEN, resolved: true }],
      'successful',
      'ITO-182',
    ],
    ['done, with no resolution', [{ ...PRODUCTION, resolved: false }], 'successful', 'ITO-181'],
  ];

  it.each(cases)('%s', (_name, changes, state, key) => {
    const verdict = changeVerdict(changes);
    expect(verdict?.state).toBe(state);
    expect(verdict?.change.key).toBe(key);
  });

  it('two finished changes to production: the newest', () => {
    const older = { ...PRODUCTION, resolvedAt: '2026-03-01T00:00:00.000Z' };
    const newer = {
      ...record('ITO-190', 'Deployment 20 for "Billing: branches:master" to Production'),
      resolvedAt: '2026-04-01T00:00:00.000Z',
    };
    expect(changeVerdict([older, newer])?.change.key).toBe('ITO-190');
  });
});

describe('recordsChangeEvidence: records written by a pipeline or a person come first', () => {
  const live = changeVerdict([PRODUCTION]);
  const short = changeVerdict([TEST]);
  const held = (kind: string, state = 'successful', deploymentSeq?: number): HeldEvidence => ({
    kind,
    state,
    deploymentSeq,
  });
  const cases: Array<[string, HeldEvidence | undefined, typeof live, boolean]> = [
    ['no change records: nothing', undefined, undefined, false],
    ['no evidence yet: production', undefined, live, true],
    ['no evidence yet: Test only', undefined, short, true],
    ['Jira deployment search (E1) is kept', held('E1'), live, false],
    ['a rollback E1 saw is never overwritten', held('E1', 'rolled_back'), live, false],
    ['the Teamwork Graph (E2) is kept', held('E2'), live, false],
    ['the test pipeline (E3) is kept', held('E3'), live, false],
    ['an owner confirmation (E4) gives way to production', held('E4'), live, true],
    ['an owner confirmation (E4) is not undone by Test', held('E4'), short, false],
    ['the same reading again: nothing new', held('E5', 'successful', 181), live, false],
    ['Test, now production', held('E5', 'elsewhere', 179), live, true],
    ['another change to Test', held('E5', 'elsewhere', 100), short, true],
  ];

  it.each(cases)('%s', (_name, current, verdict, expected) => {
    expect(recordsChangeEvidence(current, verdict)).toBe(expected);
  });

  it('keeps the record id as the deployment sequence', () => {
    expect(changeSeq({ id: '10181' })).toBe(10181);
    expect(changeSeq({ id: 'not-a-number' })).toBeUndefined();
  });
});

describe('repositoryPlaces: one whole repository per name, never a file', () => {
  it('names each repository once, with the deployment nearest production', () => {
    const mobile = record('ITO-200', 'Deployment 2 for "Mobile: branches:master" to Test');
    const billingLower = record('ITO-201', 'Deployment 1 for "billing: branches:main" to Test');
    expect(repositoryPlaces([TEST, PRODUCTION, mobile, billingLower])).toEqual([
      { repository: 'Billing', reason: 'Deployment 14 of Billing:master, ITO-181' },
      { repository: 'Mobile', reason: 'Deployment 2 of Mobile:master, ITO-200' },
    ]);
  });

  it('proposes nothing without change records', () => {
    expect(repositoryPlaces([])).toEqual([]);
  });
});
