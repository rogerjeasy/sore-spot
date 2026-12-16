/** Sore Spot's two fields can appear after the install: they are looked for until found. */
import { describe, expect, it } from 'vitest';
import type { SiteState } from '../../src/shared/settings';
import {
  FIELD_LOOK_EVERY_MS,
  fieldsJustFound,
  fieldsKnown,
  isTimeToLookForFields,
  mergeFieldPlaces,
} from '../../src/shared/siteFields';

const NOW = new Date('2026-12-16T12:00:00.000Z');
const BOTH = { runInto: 'customfield_10050', workWaiting: 'customfield_10051' };

const site = (change: Partial<SiteState> = {}): SiteState => ({
  installedAt: NOW.toISOString(),
  baseUrl: '',
  priorityOrder: [],
  hasCodeHost: false,
  hasDeploymentInfo: false,
  pressureFields: {},
  detectedAt: NOW.toISOString(),
  ...change,
});

const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

describe('looking for the pressure fields', () => {
  it('knows them only when both are there', () => {
    expect(fieldsKnown(BOTH)).toBe(true);
    expect(fieldsKnown({ runInto: BOTH.runInto })).toBe(false);
    expect(fieldsKnown({})).toBe(false);
  });

  it('looks on a site where they were never looked for', () => {
    expect(isTimeToLookForFields(site(), NOW)).toBe(true);
  });

  it('looks at most once a minute while one is missing', () => {
    expect(isTimeToLookForFields(site({ fieldsLookedAt: ago(10_000) }), NOW)).toBe(false);
    expect(isTimeToLookForFields(site({ fieldsLookedAt: ago(FIELD_LOOK_EVERY_MS) }), NOW)).toBe(
      true,
    );
  });

  it('never looks once both are known', () => {
    expect(isTimeToLookForFields(site({ pressureFields: BOTH }), NOW)).toBe(false);
  });

  it('says when they were found just now, so every value is written', () => {
    expect(fieldsJustFound({}, BOTH)).toBe(true);
    expect(fieldsJustFound({ runInto: BOTH.runInto }, BOTH)).toBe(true);
    expect(fieldsJustFound(BOTH, BOTH)).toBe(false);
    expect(fieldsJustFound({}, { runInto: BOTH.runInto })).toBe(false);
  });

  it('keeps a field already found when a later look misses it', () => {
    const merged = mergeFieldPlaces({ pressureFields: {}, majorIncidentField: 'cf_9' }, BOTH);
    expect(merged.pressureFields).toEqual(BOTH);
    expect(merged.majorIncidentField).toBe('cf_9');
  });

  it('takes a fresh place over the one known', () => {
    const fresh = { runInto: 'customfield_1', workWaiting: 'customfield_2' };
    expect(mergeFieldPlaces({ pressureFields: fresh }, BOTH).pressureFields).toEqual(fresh);
  });
});
