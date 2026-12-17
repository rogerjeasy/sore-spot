/**
 * Jira makes Sore Spot's two pressure fields some time after the install, so the first look
 * at a new site can miss them. While one is missing, every screen, event and field job looks
 * again, at most once a minute. Once both are found, every follow-up's fields are written.
 */
import type { SiteState } from '../../shared/settings';
import {
  fieldsJustFound,
  fieldsKnown,
  isTimeToLookForFields,
  mergeFieldPlaces,
} from '../../shared/siteFields';
import { readFieldPlaces } from '../jira/site';
import { enqueue } from '../jobs/queue';
import { readSettings, readSiteState, writeSiteState } from '../store/support/settings';

/** Every field value skipped while the fields were unknown is written now, in a job. */
export async function backfillIfJustFound(before: SiteState, after: SiteState): Promise<void> {
  if (fieldsJustFound(before.pressureFields, after.pressureFields))
    await enqueue({ type: 'fields_all' });
}

async function lookAgain(site: SiteState): Promise<SiteState> {
  const stored = (await readSiteState()) ?? site;
  const found = mergeFieldPlaces(await readFieldPlaces(), stored.pressureFields);
  const next = { ...stored, ...found, fieldsLookedAt: new Date().toISOString() };
  await writeSiteState(next);
  await backfillIfJustFound(stored, next);
  return next;
}

/**
 * Whether both pressure fields are known, after a fresh look if one is due. Costs nothing
 * once they are known. A failed look is not an error: the next one comes a minute later.
 */
export async function lookForPressureFields(): Promise<boolean> {
  try {
    const { site } = await readSettings();
    if (fieldsKnown(site.pressureFields)) return true;
    if (!isTimeToLookForFields(site, new Date())) return false;
    return fieldsKnown((await lookAgain(site)).pressureFields);
  } catch (error) {
    console.warn('Sore Spot fields: look failed', error instanceof Error ? error.message : error);
    return false;
  }
}
