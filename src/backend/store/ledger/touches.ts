/** Touches: the first contact between one change and one sore spot. */
import { createMapper, insert, newId, nowIso, placeholders, select } from '../db';
import type { TouchRow } from '../rows';

const toRow = createMapper<TouchRow>();

export type NewTouch = Omit<TouchRow, 'id' | 'at'> & { at?: string };

/** Records the first contact only. Returns false when this change already touched it. */
export const recordTouch = (touch: NewTouch): Promise<boolean> =>
  insert('touch', { ...touch, id: newId(), at: touch.at ?? nowIso() }, { ignoreDuplicate: true });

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
