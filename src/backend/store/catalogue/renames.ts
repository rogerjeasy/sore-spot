/** Renamed files: a footprint entry's later paths, proposed and then decided by the owner. */
import { normalizePath } from '../../../core/paths';
import { createMapper, insert, newId, nowIso, placeholders, select, update } from '../db';
import type { PlaceRenameRow, RenameStatus } from '../rows';

const toRow = createMapper<PlaceRenameRow>();

export type NewRename = Omit<PlaceRenameRow, 'id' | 'at' | 'status'>;

/** A second report of the same rename adds nothing, and a turned-down one stays turned down. */
export const proposeRename = (rename: NewRename): Promise<boolean> =>
  insert(
    'place_rename',
    { ...rename, path: normalizePath(rename.path), id: newId(), status: 'proposed', at: nowIso() },
    { ignoreDuplicate: true },
  );

/** Only confirmed renames match. */
export async function approvedRenamesAt(paths: readonly string[]): Promise<PlaceRenameRow[]> {
  if (paths.length === 0) return [];
  const query = `SELECT * FROM place_rename
    WHERE status = 'approved' AND path IN (${placeholders(paths.length)})`;
  return select(toRow, query, [...paths]);
}

export const renamesOf = (soreSpotId: string): Promise<PlaceRenameRow[]> =>
  select(toRow, 'SELECT * FROM place_rename WHERE sore_spot_id = ? ORDER BY at DESC', [soreSpotId]);

export interface RenameDecision {
  status: Exclude<RenameStatus, 'proposed'>;
  decidedByAccountId?: string;
  decidedByName?: string;
}

/** Decides a proposed rename once. Returns false when it was already decided. */
export async function decideRename(id: string, decision: RenameDecision): Promise<boolean> {
  const changed = await update(
    'place_rename',
    { ...decision, decidedAt: nowIso() },
    { id, status: 'proposed' },
  );
  return changed > 0;
}

export async function findRename(id: string): Promise<PlaceRenameRow | undefined> {
  const rows = await select(toRow, 'SELECT * FROM place_rename WHERE id = ?', [id]);
  return rows[0];
}
