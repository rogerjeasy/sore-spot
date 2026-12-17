/**
 * Pressure in Jira's own fields (architecture, section 9.6): two number fields on every
 * follow-up, so the backlog itself can show and sort by pressure. They are cached copies,
 * never the truth. No rule reads them, and the sweep corrects them.
 */
import { kvs } from '@forge/kvs';
import type { World } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import { setAppField } from '../jira/writes';
import { enqueue } from '../jobs/queue';
import { findWorkItems, listFollowUpRoles } from '../store/catalogue/workItems';
import { readSettings } from '../store/support/settings';
import { lookForPressureFields } from './fieldLookup';
import { splitNoise } from './linkedNoise';
import type { PressureBook } from './pressure';
import { fieldCountsOf, loadPressure } from './pressure';

interface FieldValues {
  runInto: number | null;
  workWaiting: number | null;
}

const cacheKey = (followUpId: string): string => `fields:${followUpId}`;
const EMPTY: FieldValues = { runInto: null, workWaiting: null };

/**
 * On work that does not count, the fields are empty, not zero: it has no pressure to rank.
 * Linked incidents and alerts are not follow-ups, as on the board, so theirs are empty too.
 */
const valuesOf = (book: PressureBook, followUpId: string): FieldValues =>
  fieldCountsOf(book, followUpId) ?? EMPTY;

const same = (a: FieldValues | undefined, b: FieldValues): boolean =>
  a !== undefined && a.runInto === b.runInto && a.workWaiting === b.workWaiting;

/** Writes only when a number has changed, so an unchanged count costs no write. */
async function writeFields(
  followUpId: string,
  values: FieldValues,
  settings: EffectiveSettings,
): Promise<void> {
  const { runInto, workWaiting } = settings.site.pressureFields;
  if (!runInto && !workWaiting) return;
  const written = await kvs.get<FieldValues>(cacheKey(followUpId));
  if (same(written, values)) return;
  if (runInto) await setAppField(runInto, followUpId, values.runInto);
  if (workWaiting) await setAppField(workWaiting, followUpId, values.workWaiting);
  await kvs.set(cacheKey(followUpId), values);
}

/** The pressure book with linked incidents and alerts taken out, as the board ranks it. */
async function rankedBook(world: World, settings: EffectiveSettings): Promise<PressureBook> {
  const book = await loadPressure(world, settings);
  return { ...book, rows: splitNoise(book, settings).ranked };
}

/** How often, and how far apart, a field job comes back while Jira has not made the fields. */
export const FIELD_RETRY = { attempts: 8, delaySeconds: 120 } as const;

/**
 * Fields not yet known: the job comes back in two minutes, up to eight times. After that,
 * the next screen or event that finds the fields writes every follow-up's values.
 */
async function comeBackLater(followUpIds: readonly string[], attempt: number): Promise<void> {
  if (attempt >= FIELD_RETRY.attempts) return;
  const job = { type: 'fields' as const, followUpIds: [...followUpIds], attempt: attempt + 1 };
  await enqueue(job, FIELD_RETRY.delaySeconds);
}

export async function refreshPressureFields(
  followUpIds: readonly string[],
  attempt = 0,
): Promise<void> {
  if (followUpIds.length === 0) return;
  if (!(await lookForPressureFields())) return comeBackLater(followUpIds, attempt);
  const settings = await readSettings();
  const items = await findWorkItems([...new Set(followUpIds)]);
  const books = new Map<World, PressureBook>();
  for (const item of items) {
    const book = books.get(item.world) ?? (await rankedBook(item.world, settings));
    books.set(item.world, book);
    try {
      await writeFields(item.id, valuesOf(book, item.id), settings);
    } catch {
      // Nothing depends on a pressure field. The panel still computes from the ledger.
      console.warn(`Sore Spot fields could not be written: ${item.id}`);
    }
  }
}

/** The daily refresh: the 30-day window moves even on days when nothing else happens. */
export async function refreshAllPressureFields(): Promise<void> {
  const roles = await listFollowUpRoles();
  await refreshPressureFields(roles.map((role) => role.workItemId));
}
