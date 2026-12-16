import { describe, expect, it } from 'vitest';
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
