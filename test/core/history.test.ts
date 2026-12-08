import { describe, expect, it } from 'vitest';
import { checkReport, MAX_PROPOSALS, parseProposals } from '../../src/core/hunt';
import { countHeld, findReinjuries, firstReinjuryOf } from '../../src/core/reinjury';
import { findRepeats } from '../../src/core/repeats';

describe("repeats: a later sore spot on an earlier one's places", () => {
  const subjects = [
    { id: 'old', occurredAt: '2026-01-01' },
    { id: 'mid', occurredAt: '2026-04-01' },
    { id: 'new', occurredAt: '2026-09-01' },
  ];
  const places = [
    { soreSpotId: 'old', path: 'src/search/index.ts' },
    { soreSpotId: 'old', path: 'src/search/rebuild.ts' },
    { soreSpotId: 'new', path: 'src/search/rebuild.ts' },
    { soreSpotId: 'new', path: 'src/search/index.ts' },
    { soreSpotId: 'mid', path: 'src/other.ts' },
    { soreSpotId: 'ghost', path: 'src/search/index.ts' },
  ];
  const repeats = findRepeats(subjects, places);
  it('pairs later with earlier, with every shared place in order', () => {
    expect(repeats).toEqual([
      { laterId: 'new', earlierId: 'old', paths: ['src/search/index.ts', 'src/search/rebuild.ts'] },
    ]);
  });

  const heal = (id: string, occurredAt: string, state: 'healed' | 'open', stateAt: string) => ({
    id,
    occurredAt,
    state,
    stateAt,
  });
  it.each([
    [
      'healed before the later incident: re-injured',
      heal('old', '2026-01-01', 'healed', '2026-04-01'),
      153,
    ],
    [
      'healed after the later incident: not a re-injury',
      heal('old', '2026-01-01', 'healed', '2026-10-01'),
      undefined,
    ],
    ['never healed: not a re-injury', heal('old', '2026-01-01', 'open', '2026-04-01'), undefined],
  ])('%s', (_label, earlier, days) => {
    const later = heal('new', '2026-09-01', 'open', '2026-09-01');
    const found = findReinjuries(repeats, [earlier, later]);
    expect(found[0]?.daysAfterHealing).toBe(days);
  });

  it('keeps the first re-injury of each sore spot', () => {
    const first = firstReinjuryOf([
      { earlierId: 'a', laterId: 'x', daysAfterHealing: 40, paths: [] },
      { earlierId: 'a', laterId: 'y', daysAfterHealing: 12, paths: [] },
    ]);
    expect(first.get('a')?.laterId).toBe('y');
  });

  it('counts cures that held for 30 days', () => {
    const now = new Date('2026-12-01');
    const subjects = [
      heal('a', '2026-01-01', 'healed', '2026-02-01'),
      heal('b', '2026-01-01', 'healed', '2026-03-01'),
      heal('c', '2026-01-01', 'healed', '2026-11-20'),
      heal('d', '2026-01-01', 'open', '2026-02-01'),
    ];
    const held = countHeld(
      subjects,
      [{ earlierId: 'b', laterId: 'z', daysAfterHealing: 5, paths: [] }],
      now,
    );
    expect(held).toEqual({ held: 1, of: 2, afterDays: 30 });
  });
});

describe('hunt reports: untrusted input, capped and checked', () => {
  it('reads "path | reason", "path — reason" and "path - reason"', () => {
    expect(parseProposals('a.ts | same loop\n\nb.ts — same retry\nc.ts - same call\nd.ts')).toEqual(
      [
        { path: 'a.ts', reason: 'same loop' },
        { path: 'b.ts', reason: 'same retry' },
        { path: 'c.ts', reason: 'same call' },
        { path: 'd.ts', reason: '' },
      ],
    );
  });
  it.each([
    ['no reason', { path: 'a.ts', reason: '' }, 'no line of reason'],
    [
      'a long reason',
      { path: 'a.ts', reason: 'x'.repeat(301) },
      'the reason is longer than one line',
    ],
    ['an unprintable path', { path: 'a‮.ts', reason: 'r' }, 'not a plain path in the repository'],
    [
      'an unprintable reason',
      { path: 'a.ts', reason: 'r​' },
      'the reason holds characters that cannot be shown',
    ],
    [
      'a lock file',
      { path: 'web/package-lock.json', reason: 'r' },
      'a file of a kind that says nothing, such as a lock file',
    ],
    ['a known place', { path: './known.ts', reason: 'r' }, 'already known or turned down'],
  ])('drops %s', (_label, proposal, why) => {
    const result = checkReport([proposal], new Set(['known.ts']), ['**/package-lock.json']);
    expect(result.accepted).toEqual([]);
    expect(result.dropped[0]?.why).toBe(why);
  });
  it('accepts at most twenty places, once each', () => {
    const proposals = Array.from({ length: MAX_PROPOSALS + 2 }, (_, index) => ({
      path: `f${index}.ts`,
      reason: 'r',
    }));
    const result = checkReport([...proposals, { path: 'f0.ts', reason: 'again' }], new Set(), []);
    expect(result.accepted).toHaveLength(MAX_PROPOSALS);
    expect(result.dropped.map((drop) => drop.why)).toEqual([
      'more than 20 places',
      'more than 20 places',
      'already known or turned down',
    ]);
  });
});
