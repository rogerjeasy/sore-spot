import { describe, expect, it } from 'vitest';
import type { FootprintFact } from '../../src/core/matcher';
import { isPlanningMatch, matchFootprint, repositoryKeysOf } from '../../src/core/matcher';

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

describe('matchFootprint: a file entry and the repository spelled another way', () => {
  const at = (repository: string, entry = 'wikimedia/operations-puppet') =>
    matchFootprint(
      [file({ repository: entry, path: 'modules/varnish/manifests/instance.pp' })],
      places({ repository, paths: ['modules/varnish/manifests/instance.pp'] }),
    ).matches.length;
  it.each([
    'wikimedia/operations-puppet',
    'Wikimedia/Operations-Puppet',
    'github.com/wikimedia/operations-puppet',
    'https://github.com/Wikimedia/operations-puppet.git',
    'operations-puppet',
  ])('an entry of wikimedia/operations-puppet matches a check naming %s', (repository) => {
    expect(at(repository)).toBe(1);
  });
  it('an entry named by the repository’s name alone matches a check naming owner and name', () => {
    expect(at('wikimedia/operations-puppet', 'operations-puppet')).toBe(1);
    expect(at('Wikimedia/operations-puppet', 'Operations-Puppet')).toBe(1);
  });
  it('another owner’s repository of the same name is another repository', () => {
    expect(at('rogerjeasy/operations-puppet')).toBe(0);
  });
  it('a name that only contains it is another repository', () => {
    expect(at('wikimedia/operations-puppet-ui')).toBe(0);
    expect(at('operations-puppet-ui', 'operations-puppet')).toBe(0);
  });
  const path = 'modules/varnish/manifests/instance.pp';
  it('an ambiguous bare name fails closed: every owner’s entry matches, and the result says so', () => {
    const twoOwners = [
      file({ entryId: 'a', soreSpotId: 's1', repository: 'wikimedia/operations-puppet', path }),
      file({ entryId: 'b', soreSpotId: 's2', repository: 'fork/operations-puppet', path }),
    ];
    const bare = matchFootprint(
      twoOwners,
      places({ repository: 'operations-puppet', paths: [path] }),
    );
    expect(bare.matches.map((match) => match.soreSpotId).sort()).toEqual(['s1', 's2']);
    expect(bare.ambiguousRepository).toBe(true);
    const full = matchFootprint(
      twoOwners,
      places({ repository: 'fork/operations-puppet', paths: [path] }),
    );
    expect(full.matches.map((match) => match.soreSpotId)).toEqual(['s2']);
    expect(full.ambiguousRepository).toBe(false);
  });
  it('a bare name with one owner at that path is not ambiguous', () => {
    const one = [file({ repository: 'wikimedia/operations-puppet', path })];
    const result = matchFootprint(one, places({ repository: 'operations-puppet', paths: [path] }));
    expect(result.matches).toHaveLength(1);
    expect(result.ambiguousRepository).toBe(false);
  });
  it('a proposed or removed entry of another owner never makes the approved one ambiguous', () => {
    for (const status of ['proposed', 'removed'] as const) {
      const entries = [
        file({ entryId: 'a', soreSpotId: 's1', repository: 'wikimedia/operations-puppet', path }),
        file({
          entryId: 'b',
          soreSpotId: 's2',
          repository: 'evil/operations-puppet',
          path,
          status,
        }),
      ];
      const result = matchFootprint(
        entries,
        places({ repository: 'operations-puppet', paths: [path] }),
      );
      expect(result.matches.map((match) => match.soreSpotId)).toEqual(['s1']);
      expect(result.ambiguousRepository).toBe(false);
    }
  });
});

describe('matchFootprint: a whole repository from a deployment record', () => {
  const repo = (change: Partial<FootprintFact> = {}): FootprintFact =>
    file({ kind: 'repo', repository: 'billing', path: undefined, ...change });

  const cases: Array<[string, Partial<FootprintFact>, ReturnType<typeof places>, boolean]> = [
    [
      'a change naming files in that repository, by owner and name',
      {},
      places({ repository: 'acme/billing', paths: ['src/invoice.ts'] }),
      true,
    ],
    [
      'the repository by its name alone',
      {},
      places({ repository: 'Billing', paths: ['src/invoice.ts'] }),
      true,
    ],
    [
      'a Bitbucket address',
      {},
      places({ repository: 'https://bitbucket.org/acme/billing.git', paths: ['a.ts'] }),
      true,
    ],
    ['another repository', {}, places({ repository: 'acme/mobile' }), false],
    ['a name that only contains it', {}, places({ repository: 'acme/billing-ui' }), false],
    ['no repository named: never by path', {}, places({ repository: undefined }), false],
    [
      'still proposed: warns nobody',
      { status: 'proposed' },
      places({ repository: 'acme/billing' }),
      false,
    ],
    [
      'an owner on the place must agree',
      { repository: 'acme/billing' },
      places({ repository: 'other/billing' }),
      false,
    ],
  ];
  it.each(cases)('%s', (_label, entry, change, matched) => {
    expect(matchFootprint([repo(entry)], change).matches.length > 0).toBe(matched);
  });

  it('is a planning note, never by path, and a file beside it is not', () => {
    const byRepository = matchFootprint([repo()], places({ repository: 'acme/billing' }));
    expect(byRepository.matchedByPathOnly).toBe(false);
    expect(isPlanningMatch(byRepository.matches[0]?.entries ?? [])).toBe(true);
    const withFile = matchFootprint(
      [repo(), file({ entryId: 'e2', repository: 'acme/billing' })],
      places({ repository: 'acme/billing' }),
    );
    expect(isPlanningMatch(withFile.matches[0]?.entries ?? [])).toBe(false);
  });

  it('a service alone is a planning note too', () => {
    expect(isPlanningMatch([{ kind: 'service' }])).toBe(true);
    expect(isPlanningMatch([{ kind: 'rhyme' }])).toBe(false);
  });

  it('asks for a repository under both of its names', () => {
    expect(repositoryKeysOf('https://bitbucket.org/acme/billing.git')).toEqual([
      'acme/billing',
      'billing',
    ]);
    expect(repositoryKeysOf('Billing')).toEqual(['billing']);
    expect(repositoryKeysOf(undefined)).toEqual([]);
  });
});
