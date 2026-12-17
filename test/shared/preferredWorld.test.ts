/**
 * Which records the board and the dashboard gadget show when nobody asked for one: the site's
 * own whenever it has any, the public sample only when it has none.
 */
import { describe, expect, it } from 'vitest';
import { preferredWorld } from '../../src/shared/worldChoice';

const worlds = (real: number, sample: number) => [
  { world: 'real' as const, soreSpots: real },
  { world: 'sample' as const, soreSpots: sample },
];

describe('the default records', () => {
  it('are the site’s own whenever it has any, however large the sample', () => {
    expect(preferredWorld(worlds(1, 40))).toBe('real');
  });
  it('are the sample only when the site has nothing of its own', () => {
    expect(preferredWorld(worlds(0, 40))).toBe('sample');
    expect(preferredWorld(worlds(0, 0))).toBe('real');
  });
  it('are what a gadget or a link asked for, when it asked', () => {
    expect(preferredWorld(worlds(4, 40), 'sample')).toBe('sample');
  });
});
