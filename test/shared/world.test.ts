import { describe, expect, it } from 'vitest';
import { asWorld } from '../../src/shared/domain';
import { gadgetWorld } from '../../src/shared/gadgetConfig';

describe('a world named by a screen or a saved gadget setting', () => {
  it('is one of the two worlds, or none', () => {
    expect(asWorld('real')).toBe('real');
    expect(asWorld('sample')).toBe('sample');
    for (const other of ['auto', 'REAL', '', undefined, null, 1, { world: 'real' }]) {
      expect(asWorld(other)).toBeUndefined();
    }
  });

  it("is read from the gadget's saved configuration, and missing means the default", () => {
    expect(gadgetWorld({ extension: { gadgetConfiguration: { world: 'sample' } } })).toBe('sample');
    expect(gadgetWorld({ extension: { gadgetConfiguration: { world: 'auto' } } })).toBeUndefined();
    expect(gadgetWorld({ extension: {} })).toBeUndefined();
    expect(gadgetWorld(undefined)).toBeUndefined();
  });
});
