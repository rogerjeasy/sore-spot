import { describe, expect, it } from 'vitest';
import type { FootprintFact } from '../../src/core/matcher';
import { matchFootprint } from '../../src/core/matcher';

const file = (change: Partial<FootprintFact> = {}): FootprintFact => ({
  entryId: 'e1',
  soreSpotId: 's1',
  kind: 'file',
  status: 'approved',
  repository: 'acme/api',
  path: 'src/billing/charge.ts',
  ...change,
});

const places = (change: { repository?: string; paths?: string[]; services?: string[] } = {}) => ({
  repository: 'acme/api',
  paths: ['src/billing/charge.ts'],
  services: [],
  ...change,
});

describe('matchFootprint: exact matching of approved places', () => {
  const cases: Array<[string, Partial<FootprintFact>, ReturnType<typeof places>, boolean]> = [
    ['same repository and path', {}, places(), true],
    ['path spelled with ./', {}, places({ paths: ['./src/billing/charge.ts'] }), true],
    ['other path', {}, places({ paths: ['src/billing/refund.ts'] }), false],
    [
      'path differs in case: paths are exact',
      {},
      places({ paths: ['src/Billing/charge.ts'] }),
      false,
    ],
    ['other repository', {}, places({ repository: 'acme/web' }), false],
    [
      'Bitbucket full name against an https address',
      { repository: 'acme/api' },
      places({ repository: 'https://bitbucket.org/acme/api.git' }),
      true,
    ],
    [
      'Bitbucket full name against an ssh address',
      { repository: 'acme/api' },
      places({ repository: 'git@bitbucket.org:acme/api.git' }),
      true,
    ],
    [
      'stored with host, asked by full name',
      { repository: 'bitbucket.org/acme/api' },
      places({ repository: 'acme/api' }),
      true,
    ],
    [
      'github address against a GitHub-style entry',
      { repository: 'https://github.com/acme/api' },
      places({ repository: 'git@github.com:acme/api.git' }),
      true,
    ],
    ['no repository named in the change: path alone', {}, places({ repository: undefined }), true],
    ['no repository on the entry: path alone', { repository: undefined }, places(), true],
    ['proposed places warn nobody', { status: 'proposed' }, places(), false],
    ['removed places warn nobody', { status: 'removed' }, places(), false],
    [
      'a silent file never matches',
      { path: 'package-lock.json' },
      places({ paths: ['package-lock.json'] }),
      false,
    ],
    [
      'a service by name, any case',
      { kind: 'service', path: undefined, serviceName: 'Payments' },
      places({ paths: [], services: [' payments '] }),
      true,
    ],
    [
      'a service of another name',
      { kind: 'service', path: undefined, serviceName: 'Payments' },
      places({ paths: [], services: ['Billing'] }),
      false,
    ],
    [
      'a service entry never matches a path',
      { kind: 'service', serviceName: 'Payments' },
      places(),
      false,
    ],
  ];
  it.each(cases)('%s', (_label, entry, change, matched) => {
    const result = matchFootprint([file(entry)], change, ['**/package-lock.json']);
    expect(result.matches.length > 0).toBe(matched);
  });

  it('gives one card per sore spot, never one per file', () => {
    const entries = [
      file({ entryId: 'e1' }),
      file({ entryId: 'e2', path: 'src/billing/refund.ts' }),
      file({ entryId: 'e3', soreSpotId: 's2' }),
    ];
    const result = matchFootprint(
      entries,
      places({ paths: ['src/billing/charge.ts', 'src/billing/refund.ts'] }),
    );
    expect(result.matches.map((match) => match.soreSpotId).sort()).toEqual(['s1', 's2']);
    expect(result.matches.find((match) => match.soreSpotId === 's1')?.entries).toHaveLength(2);
  });

  it('marks a match made only through same-cause places', () => {
    const result = matchFootprint([file({ kind: 'rhyme' })], places());
    expect(result.matches[0]?.sameCauseOnly).toBe(true);
    expect(matchFootprint([file()], places()).matches[0]?.sameCauseOnly).toBe(false);
  });

  it('says when a file matched by path only', () => {
    expect(matchFootprint([file()], places({ repository: undefined })).matchedByPathOnly).toBe(
      true,
    );
    expect(matchFootprint([file()], places()).matchedByPathOnly).toBe(false);
    const service = file({ kind: 'service', serviceName: 'Payments' });
    const byService = matchFootprint(
      [service],
      places({ repository: undefined, paths: [], services: ['Payments'] }),
    );
    expect(byService.matchedByPathOnly).toBe(false);
  });
});
