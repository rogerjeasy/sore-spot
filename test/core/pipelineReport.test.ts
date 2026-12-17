/** What a pipeline's signed report may do: its own repository, its own runs, once each. */
import { describe, expect, it } from 'vitest';
import type { BridgeDeploymentRequest } from '../../src/shared/bridge/deployment';
import {
  isSameReport,
  repositoryRefusal,
  repositoryVerdict,
  rollbackRefusal,
  sequenceOf,
} from '../../src/core/pipelineReport';
import { evaluateFollowUp } from '../../src/core/lifecycle';

const DEPLOYED: BridgeDeploymentRequest = {
  kind: 'deployment',
  repository: 'acme/app',
  keys: ['FERN-15'],
  state: 'successful',
  environment: { name: 'Production', type: 'production' },
  pipeline: { provider: 'GitHub Actions', name: 'workflow Deploy', runId: 42 },
};
const ROLLBACK: BridgeDeploymentRequest = {
  ...DEPLOYED,
  state: 'rolled_back',
  pipeline: { ...DEPLOYED.pipeline, runId: 50 },
  rollbackOf: 42,
};
const HELD = { kind: 'E6', state: 'successful', deploymentSeq: 42 };

describe('sequenceOf and isSameReport: each run once', () => {
  it('a deployment is its own run; a rollback is the run it takes back', () => {
    expect(sequenceOf(DEPLOYED)).toBe(42);
    expect(sequenceOf(ROLLBACK)).toBe(42);
  });
  it.each([
    ['the same run again', HELD, DEPLOYED, true],
    ['a later run', { ...HELD, deploymentSeq: 41 }, DEPLOYED, false],
    ['the same number from the test pipeline', { ...HELD, kind: 'E3' }, DEPLOYED, false],
    ['the rollback of a deployment', HELD, ROLLBACK, false],
    ['the same rollback again', { ...HELD, state: 'rolled_back' }, ROLLBACK, true],
    ['nothing held', undefined, DEPLOYED, false],
  ])('%s', (_label, held, request, same) => {
    expect(isSameReport(held, request)).toBe(same);
  });
});

describe('repositoryVerdict: a pipeline speaks for its own repository', () => {
  it.each([
    ['no place names a repository', [{ status: 'approved' }], 'none'],
    ['the same repository', [{ status: 'approved', repository: 'acme/app' }], 'same'],
    [
      'the same repository, written as an address',
      [{ status: 'approved', repository: 'https://github.com/Acme/app.git' }],
      'same',
    ],
    ['a place named by its name alone', [{ status: 'approved', repository: 'app' }], 'same'],
    ['another repository', [{ status: 'approved', repository: 'acme/billing' }], 'other'],
    [
      'another repository, only proposed: not yet a place',
      [{ status: 'proposed', repository: 'acme/billing' }],
      'none',
    ],
    [
      'one of several places is this repository',
      [
        { status: 'approved', repository: 'acme/billing' },
        { status: 'approved', repository: 'acme/app' },
      ],
      'same',
    ],
  ])('%s', (_label, places, verdict) => {
    expect(repositoryVerdict(places, 'acme/app')).toBe(verdict);
  });
});

describe('rollbackRefusal: a pipeline takes back only its own report', () => {
  const EARLIER = { repository: 'acme/app', runId: 42 };
  it('takes back its own latest report of that run', () => {
    expect(rollbackRefusal(HELD, EARLIER, ROLLBACK)).toBeUndefined();
  });
  it.each([
    ['a hand-made record', { ...HELD, kind: 'E3' }, EARLIER],
    ['a deployment Jira’s search found', { ...HELD, kind: 'E1' }, EARLIER],
    ['another run on record', { ...HELD, deploymentSeq: 41 }, EARLIER],
    ['a deployment already rolled back', { ...HELD, state: 'rolled_back' }, EARLIER],
    ['nothing on record', undefined, EARLIER],
    ['a report from another repository', HELD, { repository: 'acme/billing', runId: 42 }],
    ['no report of that run in the ledger', HELD, undefined],
  ])('refuses %s', (_label, held, earlier) => {
    expect(rollbackRefusal(held, earlier, ROLLBACK)).toMatch(
      /not run 42 of acme\/app, so its rollback was refused/,
    );
  });
});

describe('the healing rule still decides', () => {
  it('a pipeline’s report does not make an unfinished follow-up count', () => {
    const evaluation = evaluateFollowUp(
      {
        workItemId: '1',
        key: 'FERN-15',
        statusCategory: 'in_progress',
        declined: false,
        codeStatement: 'has_code',
        hasCommits: true,
        evidence: { kind: 'E6', state: 'successful', at: '2026-12-16T00:00:00Z', readHow: 'r' },
      },
      { hasCodeHost: true, hasDeploymentInfo: true, installedAt: '2026-01-01T00:00:00Z' },
    );
    expect(evaluation).toMatchObject({ verdict: 'not_done', counts: false });
  });
});

describe('repositoryRefusal: whose report may heal a sore spot that names no repository', () => {
  const scoped = { scoped: true, allowUnnamed: false };
  it.each([
    ['the same repository, scoped', ['same'], scoped, false],
    ['none named, the site-wide secret', ['none'], { scoped: false, allowUnnamed: false }, false],
    ['none named, scoped', ['none'], scoped, true],
    [
      'none named, scoped, allowed by an admin',
      ['none'],
      { scoped: true, allowUnnamed: true },
      false,
    ],
    ['another repository, even allowed', ['other'], { scoped: true, allowUnnamed: true }, true],
    ['one same, one none, scoped', ['same', 'none'], scoped, true],
  ] as const)('%s', (_label, verdicts, reach, refused) => {
    expect(repositoryRefusal(verdicts, reach, 'acme/app') !== undefined).toBe(refused);
  });
});
