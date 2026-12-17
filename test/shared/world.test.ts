import { describe, expect, it } from 'vitest';
import { asWorld } from '../../src/shared/domain';
import { gadgetSettingNote, gadgetWorld } from '../../src/shared/gadgetConfig';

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

describe('a gadget set to the sample on a site with records of its own', () => {
  it('says so, and how to change it', () => {
    expect(gadgetSettingNote({ world: 'sample', pinned: true, siteHasRecords: true })).toBe(
      'This gadget is set to show the public sample. This site has records of its own: edit the gadget and choose “This site’s records”.',
    );
  });
  it('says nothing when it shows the site, or the site has nothing yet', () => {
    expect(gadgetSettingNote({ world: 'real', pinned: true, siteHasRecords: true })).toBe('');
    expect(gadgetSettingNote({ world: 'sample', pinned: false, siteHasRecords: false })).toBe('');
  });
});
