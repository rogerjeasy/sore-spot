import { describe, expect, it } from 'vitest';
import { backfillLine, knownNames, mentions, soreSpotsNamed } from '../../src/core/backfillMatch';

const KNOWN = [
  { soreSpotId: 's1', key: 'WMF-1', title: 'Varnish: upload unreachable' },
  { soreSpotId: 's1', key: 'WMF-7', title: 'T216140: test VCL changes in CI' },
  { soreSpotId: 's2', key: 'WMF-9', title: 'Gerrit exporter (T184086)' },
  { soreSpotId: 's3', key: 'WMF-7', title: 'T216140: test VCL changes in CI' },
];

describe('mentions', () => {
  it.each([
    ['T216140: test VCL', 'T216140', true],
    ['see (t216140)', 'T216140', true],
    ['T2161400 is another task', 'T216140', false],
    ['XT216140', 'T216140', false],
    ['anything', '', false],
    ['a.b matches only a.b', 'a.b', true],
    ['axb, the escaped dot is no wildcard', 'a.b', false],
  ])('%j mentions %j: %s', (text, id, found) => {
    expect(mentions(text, id)).toBe(found);
  });
});

describe('soreSpotsNamed', () => {
  it('a key names every sore spot it plays a role in, each once', () => {
    expect(soreSpotsNamed({ key: 'WMF-7' }, KNOWN)).toEqual(['s1', 's3']);
    expect(soreSpotsNamed({ key: 'WMF-1' }, KNOWN)).toEqual(['s1']);
    expect(soreSpotsNamed({ key: 'OPS-1' }, KNOWN)).toEqual([]);
  });
  it('another tracker’s id names a sore spot only through a summary it knows', () => {
    expect(soreSpotsNamed({ ref: 'T184086' }, KNOWN)).toEqual(['s2']);
    expect(soreSpotsNamed({ ref: 'T1' }, KNOWN)).toEqual([]);
  });
  it('says where the files came from', () => {
    expect(backfillLine({ ref: 'T216140' }, 'acme/api')).toBe(
      'past commits naming T216140 in acme/api',
    );
  });
});

describe('knownNames', () => {
  it('gives the same answer as soreSpotsNamed, name by name', () => {
    const names = [
      { key: 'WMF-7' },
      { key: 'OPS-1' },
      { ref: 'T216140' },
      { ref: 't184086' },
      { ref: 'T1' },
      { ref: 'VCL' },
      { ref: 'test.vcl' },
    ];
    const known = [...KNOWN, { soreSpotId: 's4', key: 'WMF-10', title: 'Move test.vcl' }];
    expect(knownNames(names, known)).toEqual(
      names.filter((named) => soreSpotsNamed(named, known).length > 0),
    );
    expect(knownNames(names, known).map((named) => named.key ?? named.ref)).toEqual([
      'WMF-7',
      'T216140',
      't184086',
      'VCL',
      'test.vcl',
    ]);
  });
});
