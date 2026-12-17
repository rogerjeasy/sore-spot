/** Touches: the first contact between one change and one sore spot. */
import { createMapper, insert, insertMany, newId, nowIso, placeholders, select } from '../db';
import type { TouchRow } from '../rows';

const toRow = createMapper<TouchRow>();

export type NewTouch = Omit<TouchRow, 'id' | 'at'> & { at?: string };

/** Records the first contact only. Returns false when this change already touched it. */
export const recordTouch = (touch: NewTouch): Promise<boolean> =>
  insert('touch', { ...touch, id: newId(), at: touch.at ?? nowIso() }, { ignoreDuplicate: true });

/**
 * Every footprint entry a check found this change matching on a sore spot, each kept once.
 * Written, never changed: what an answer is given for is read from it.
 */
export async function recordTouchPlaces(
  soreSpotId: string,
  changeKey: string,
  entryIds: readonly string[],
): Promise<void> {
  const at = nowIso();
  const rows = [...new Set(entryIds)].map((entryId) => ({
    id: newId(),
    soreSpotId,
    changeKey,
    entryId,
    at,
  }));
  if (rows.length > 0) await insertMany('touch_place', rows, { ignoreDuplicate: true });
}

/** The footprint entries this change has matched on this sore spot, in any check so far. */
export async function placesTouched(soreSpotId: string, changeKey: string): Promise<string[]> {
  const rows = await select(
    createMapper<{ entryId: string }>(),
    'SELECT entry_id FROM touch_place WHERE sore_spot_id = ? AND change_key = ?',
    [soreSpotId, changeKey],
  );
  return rows.map((row) => row.entryId);
}

/** Rows a statement writes at most: a request's hits go in a few statements, not hundreds. */
const ROWS_PER_STATEMENT = 100;

/**
 * Many first contacts at once, as recordTouch writes one: a change that already touched a sore
 * spot is left alone. Returns how many were new.
 */
export async function recordTouchesAll(touches: readonly NewTouch[]): Promise<number> {
  const at = nowIso();
  // Every row names the same columns, in the same order.
  const rows = touches.map((touch) => ({
    id: newId(),
    soreSpotId: touch.soreSpotId,
    changeKey: touch.changeKey,
    workItemId: touch.workItemId ?? null,
    workItemKey: touch.workItemKey ?? null,
    workItemTitle: touch.workItemTitle ?? null,
    actorKind: touch.actorKind,
    actorHash: touch.actorHash,
    surface: touch.surface,
    entryId: touch.entryId ?? null,
    place: touch.place,
    world: touch.world,
    at: touch.at ?? at,
  }));
  let written = 0;
  for (let start = 0; start < rows.length; start += ROWS_PER_STATEMENT)
    written += await insertMany('touch', rows.slice(start, start + ROWS_PER_STATEMENT), {
      ignoreDuplicate: true,
    });
  return written;
}

export interface FirstLiveTouch {
  soreSpotId: string;
  firstAt: string;
}

const toFirstLive = createMapper<FirstLiveTouch>();

/**
 * For each of these sore spots, the first time a change hit it live: a check, a panel or a
 * tool, never a past commit read by backfill. History counts only the time before it.
 */
export async function firstLiveTouches(soreSpotIds: readonly string[]): Promise<FirstLiveTouch[]> {
  if (soreSpotIds.length === 0) return [];
  const query = `SELECT sore_spot_id, MIN(at) AS first_at FROM touch
    WHERE sore_spot_id IN (${placeholders(soreSpotIds.length)}) AND surface <> 'history'
    GROUP BY sore_spot_id`;
  return select(toFirstLive, query, [...soreSpotIds]);
}

export async function touchesSince(
  soreSpotIds: readonly string[],
  since: string,
): Promise<TouchRow[]> {
  if (soreSpotIds.length === 0) return [];
  const query = `SELECT * FROM touch
    WHERE sore_spot_id IN (${placeholders(soreSpotIds.length)}) AND at >= ? ORDER BY at DESC`;
  return select(toRow, query, [...soreSpotIds, since]);
}

/** The touches that already exist for one change. The work item panel starts from these. */
export const touchesOfChange = (changeKey: string): Promise<TouchRow[]> =>
  select(toRow, 'SELECT * FROM touch WHERE change_key = ?', [changeKey]);

export interface LastTouch {
  entryId: string;
  lastAt: string;
}

const toLastTouch = createMapper<LastTouch>();

/** For each footprint entry of these sore spots, the last time a change met it. */
export async function lastTouchPerEntry(soreSpotIds: readonly string[]): Promise<LastTouch[]> {
  if (soreSpotIds.length === 0) return [];
  const query = `SELECT entry_id, MAX(at) AS last_at FROM touch
    WHERE sore_spot_id IN (${placeholders(soreSpotIds.length)}) AND entry_id IS NOT NULL
    GROUP BY entry_id`;
  return select(toLastTouch, query, [...soreSpotIds]);
}
