/**
 * Jira's deployment search answers each clause on its own: "some deployment is to production"
 * and "some deployment succeeded" may be two different deployments. A hit is only a candidate;
 * the verdict holds only when every order of the records would give the graph's verdict too.
 */
import { describe, expect, it } from 'vitest';
import { productionVerdict } from '../../src/core/chain';
import type { SearchFacts } from '../../src/core/deploymentSearch';
import { isWithheld, searchVerdict } from '../../src/core/deploymentSearch';
import type { ChainDeployment } from '../../src/shared/views/chain';

type Record = Pick<ChainDeployment, 'environmentType' | 'state'>;

const factsOf = (records: readonly Record[]): SearchFacts => ({
  production: records.some((record) => record.environmentType === 'production'),
  successful: records.some((record) => record.state === 'successful'),
  rolledBack: records.some((record) => record.state === 'rolled_back'),
  onlyProduction: records.every((record) => record.environmentType === 'production'),
  onlySuccessful: records.every((record) => record.state === 'successful'),
});

const ENVIRONMENTS = ['production', 'staging'];
const STATES = ['successful', 'failed', 'rolled_back', 'in_progress'];
const KINDS: Record[] = ENVIRONMENTS.flatMap((environmentType) =>
  STATES.map((state) => ({ environmentType, state })),
);

/** Every set of one to three records, each in every order. */
function* everySet(): Generator<Record[]> {
  for (const a of KINDS) {
    yield [a];
    for (const b of KINDS) {
      yield [a, b];
      for (const c of KINDS) yield [a, b, c];
    }
  }
}

const dated = (records: readonly Record[]): ChainDeployment[] =>
  records.map((record, index) => ({
    ...record,
    name: `d${index}`,
    environment: record.environmentType,
    at: new Date(Date.UTC(2026, 0, 1 + index)).toISOString(),
  }));

describe('searchVerdict', () => {
  it('staging successful and production failed is not a production deployment', () => {
    const records = [
      { environmentType: 'staging', state: 'successful' },
      { environmentType: 'production', state: 'failed' },
    ];
    expect(searchVerdict(factsOf(records))).toBeUndefined();
  });

  it('staging rolled back and production successful is not a rollback', () => {
    const records = [
      { environmentType: 'staging', state: 'rolled_back' },
      { environmentType: 'production', state: 'successful' },
    ];
    expect(searchVerdict(factsOf(records))).toBeUndefined();
  });

  it('staging and production both successful is a production deployment', () => {
    const records = [
      { environmentType: 'staging', state: 'successful' },
      { environmentType: 'production', state: 'successful' },
    ];
    expect(searchVerdict(factsOf(records))).toBe('successful');
  });

  it('a production deployment, a failed one beside it, is still deployed', () => {
    const records = [
      { environmentType: 'production', state: 'failed' },
      { environmentType: 'production', state: 'successful' },
    ];
    expect(searchVerdict(factsOf(records))).toBe('successful');
  });

  it('a production deployment rolled back, nothing else successful, is a rollback', () => {
    const records = [{ environmentType: 'production', state: 'rolled_back' }];
    expect(searchVerdict(factsOf(records))).toBe('rolled_back');
  });

  it('never disagrees with the graph’s rule, in any order of the records', () => {
    let decided = 0;
    for (const records of everySet()) {
      const verdict = searchVerdict(factsOf(records));
      if (!verdict) continue;
      decided += 1;
      expect(productionVerdict(dated(records))?.state, JSON.stringify(records)).toBe(verdict);
    }
    expect(decided).toBeGreaterThan(50);
  });
});

describe('isWithheld: a production deployment and a success, and no verdict', () => {
  it.each([
    [
      'staging successful, production failed',
      [
        ['staging', 'successful'],
        ['production', 'failed'],
      ],
      true,
    ],
    [
      'production successful, staging rolled back',
      [
        ['staging', 'rolled_back'],
        ['production', 'successful'],
      ],
      true,
    ],
    ['production successful alone: a verdict', [['production', 'successful']], false],
    ['no production deployment', [['staging', 'successful']], false],
    ['production failed alone: no success', [['production', 'failed']], false],
  ])('%s', (_name, pairs, withheld) => {
    const records = pairs.map(([environmentType, state]) => ({ environmentType, state }));
    expect(isWithheld(factsOf(records as Record[]))).toBe(withheld);
  });
});
