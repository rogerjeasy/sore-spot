/**
 * The waiting list: work that cannot go ahead safely until a follow-up ships.
 * Joining and release are both rows. A work item waits while its latest row is "added".
 */
import type { World } from '../../../shared/domain';
import { createMapper, insert, newId, nowIso, select } from '../db';
import type { WaitingEntryRow } from '../rows';

const toRow = createMapper<WaitingEntryRow>({ ignore: ['recency'] });

export type NewWaitingEntry = Omit<WaitingEntryRow, 'id' | 'at'> & { at?: string };

/** Returns false when this exact entry is already on record. */
export const recordWaitingEntry = (entry: NewWaitingEntry): Promise<boolean> =>
  insert(
    'waiting_entry',
    { ...entry, id: newId(), at: entry.at ?? nowIso() },
    { ignoreDuplicate: true },
  );

const LATEST_PER_PAIR = `
  SELECT * FROM (
    SELECT w.*, ROW_NUMBER() OVER (
      PARTITION BY w.work_item_id, w.follow_up_id ORDER BY w.at DESC, w.id DESC
    ) AS recency
    FROM waiting_entry w WHERE %WHERE%
  ) ranked WHERE recency = 1 AND kind = %KIND% ORDER BY at`;

const latest = (where: string, kind: WaitingEntryRow['kind']): string =>
  LATEST_PER_PAIR.replace('%WHERE%', where).replace('%KIND%', `'${kind}'`);

/** Everything still waiting, in one world. */
export const listWaiting = (world: World): Promise<WaitingEntryRow[]> =>
  select(toRow, latest('w.world = ?', 'added'), [world]);

export const listWaitingFor = (followUpId: string): Promise<WaitingEntryRow[]> =>
  select(toRow, latest('w.follow_up_id = ?', 'added'), [followUpId]);

/** Work that was told to go ahead when this follow-up shipped. A rollback tells it to stop. */
export const listReleasedBy = (followUpId: string): Promise<WaitingEntryRow[]> =>
  select(toRow, latest('w.follow_up_id = ?', 'released'), [followUpId]);

export const listWaitingOf = (workItemId: string): Promise<WaitingEntryRow[]> =>
  select(toRow, latest('w.work_item_id = ?', 'added'), [workItemId]);

/** Pairs this work item was let off, by a shipping, an answer changed or its own ending. */
export const listReleasedOf = (workItemId: string): Promise<WaitingEntryRow[]> =>
  select(toRow, latest('w.work_item_id = ?', 'released'), [workItemId]);

/** Every release from a waiting list on or after a day, in one world. */
export const listReleasedSince = (world: World, since: string): Promise<WaitingEntryRow[]> =>
  select(
    toRow,
    "SELECT * FROM waiting_entry WHERE world = ? AND kind = 'released' AND at >= ? ORDER BY at",
    [world, since],
  );
