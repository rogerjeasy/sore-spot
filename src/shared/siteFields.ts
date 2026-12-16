/**
 * Where the site keeps the fields Sore Spot reads and writes. Jira makes Sore Spot's own two
 * fields some time after the install, so the first look at a new site can miss them: until
 * both are known, they are looked for again, at most once a minute.
 */
import type { PressureFieldIds, SiteState } from './settings';

/** The fields one look at the site's field list finds. */
export type FieldPlaces = Pick<
  SiteState,
  'pressureFields' | 'affectedServicesField' | 'majorIncidentField'
>;

/** The shortest time between two looks for fields that are still missing. */
export const FIELD_LOOK_EVERY_MS = 60_000;

export const fieldsKnown = (fields: PressureFieldIds): boolean =>
  Boolean(fields.runInto && fields.workWaiting);

/** Whether to ask Jira again: a field is still missing, and the last look is old enough. */
export function isTimeToLookForFields(site: SiteState, now: Date): boolean {
  if (fieldsKnown(site.pressureFields)) return false;
  const last = site.fieldsLookedAt ? Date.parse(site.fieldsLookedAt) : 0;
  return now.getTime() - last >= FIELD_LOOK_EVERY_MS;
}

/** The fields became known just now, so every value skipped until then is still to write. */
export const fieldsJustFound = (before: PressureFieldIds, after: PressureFieldIds): boolean =>
  !fieldsKnown(before) && fieldsKnown(after);

/**
 * A fresh look wins. A pressure field it did not see keeps the place already known: a look
 * made before Jira had made the field must not forget it after another look found it.
 */
export const mergeFieldPlaces = (found: FieldPlaces, known: PressureFieldIds): FieldPlaces => ({
  ...found,
  pressureFields: {
    runInto: found.pressureFields.runInto ?? known.runInto,
    workWaiting: found.pressureFields.workWaiting ?? known.workWaiting,
  },
});
