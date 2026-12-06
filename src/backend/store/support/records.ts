/** Supporting records: what Sore Spot created in Jira, site scans, known files, the chain. */
import type { World } from '../../../shared/domain';
import { createMapper, insert, newId, nowIso, remove, select, selectOne, update } from '../db';
import type { ChainSnapshotRow, CreatedRecordRow, KnownFileRow, ScanRunRow } from '../rows';

const toCreated = createMapper<CreatedRecordRow>();
const toScan = createMapper<ScanRunRow>({ booleans: ['capped'] });
const toFile = createMapper<KnownFileRow>();
const toChain = createMapper<ChainSnapshotRow>({ json: ['payload'] });

/** The loader and "Make your own incident" keep a list of what they made, so it can be removed. */
export const rememberCreated = (
  record: Omit<CreatedRecordRow, 'id' | 'createdAt'>,
): Promise<boolean> => insert('created_record', { ...record, id: newId(), createdAt: nowIso() });

export const listCreated = (origin: CreatedRecordRow['origin']): Promise<CreatedRecordRow[]> =>
  select(toCreated, 'SELECT * FROM created_record WHERE origin = ? ORDER BY created_at', [origin]);

export const forgetCreated = (origin: CreatedRecordRow['origin']): Promise<number> =>
  remove('created_record', { origin });

export async function startScan(requestedBy?: string): Promise<ScanRunRow> {
  const row: ScanRunRow = {
    id: newId(),
    status: 'running',
    incidentsFound: 0,
    withUnfinished: 0,
    capped: false,
    requestedBy,
    startedAt: nowIso(),
  };
  await insert('scan_run', { ...row });
  return row;
}

export type ScanProgress = Partial<
  Pick<ScanRunRow, 'status' | 'incidentsFound' | 'withUnfinished' | 'oldestUnfinishedAt' | 'capped'>
>;

export const updateScan = (id: string, progress: ScanProgress): Promise<number> =>
  update(
    'scan_run',
    {
      ...progress,
      ...(progress.status && progress.status !== 'running' ? { finishedAt: nowIso() } : {}),
    },
    { id },
  );

export const latestScan = (): Promise<ScanRunRow | undefined> =>
  selectOne(toScan, 'SELECT * FROM scan_run ORDER BY started_at DESC LIMIT 1');

export const addKnownFile = (file: Omit<KnownFileRow, 'id'>): Promise<boolean> =>
  insert('known_file', { ...file, id: newId() }, { ignoreDuplicate: true });

export const listKnownFiles = (world: World): Promise<KnownFileRow[]> =>
  select(toFile, 'SELECT * FROM known_file WHERE world = ? ORDER BY path', [world]);

export async function saveChainSnapshot(
  snapshot: Omit<ChainSnapshotRow, 'id' | 'readAt'>,
): Promise<ChainSnapshotRow> {
  const row: ChainSnapshotRow = { ...snapshot, id: newId(), readAt: nowIso() };
  await insert('chain_snapshot', { ...row });
  return row;
}

export const latestChainSnapshot = (soreSpotId: string): Promise<ChainSnapshotRow | undefined> =>
  selectOne(
    toChain,
    'SELECT * FROM chain_snapshot WHERE sore_spot_id = ? ORDER BY read_at DESC LIMIT 1',
    [soreSpotId],
  );

/** Every table that carries a world, so that the sample world can be removed in one step. */
const WORLD_TABLES = [
  'sore_spot',
  'work_item',
  'known_file',
  'decision',
  'touch',
  'answer',
  'waiting_entry',
  'deployment_evidence',
] as const;

/** Tables whose rows belong to a sore spot and carry no world of their own. */
const CHILD_TABLES = [
  'card_version',
  'footprint_entry',
  'place_rename',
  'work_role',
  'chain_snapshot',
  'transition',
  'hunt',
  'model_draft',
] as const;

export async function removeWorld(world: World, soreSpotIds: readonly string[]): Promise<void> {
  for (const soreSpotId of soreSpotIds) {
    await Promise.all(CHILD_TABLES.map((table) => remove(table, { soreSpotId })));
  }
  await Promise.all(WORLD_TABLES.map((table) => remove(table, { world })));
}

/** Tables whose rows name the sore spot they belong to. */
const SORE_SPOT_TABLES = [...CHILD_TABLES, 'decision', 'touch', 'answer', 'waiting_entry'] as const;

/** Removes one sore spot and the copies of its work items, as "Make your own incident" needs. */
export async function removeSoreSpotRows(
  soreSpotId: string,
  workItemIds: readonly string[],
): Promise<void> {
  await Promise.all(SORE_SPOT_TABLES.map((table) => remove(table, { soreSpotId })));
  await remove('sore_spot', { id: soreSpotId });
  for (const id of workItemIds) {
    await remove('work_item', { id });
    await remove('deployment_evidence', { workItemId: id });
  }
}

const toId = createMapper<{ id: string }>();

/**
 * Sore spots an earlier site scan made for incidents that promised nothing: no linked work,
 * and nothing recorded against them since. They carry no history worth keeping.
 */
export const listEmptyScanned = (): Promise<{ id: string }[]> =>
  select(
    toId,
    `SELECT s.id FROM sore_spot s WHERE s.world = 'real' AND s.origin = 'scan'
      AND NOT EXISTS (SELECT 1 FROM work_role r WHERE r.sore_spot_id = s.id)
      AND NOT EXISTS (SELECT 1 FROM touch t WHERE t.sore_spot_id = s.id)
      AND NOT EXISTS (SELECT 1 FROM card_version c WHERE c.sore_spot_id = s.id)
      AND NOT EXISTS (SELECT 1 FROM decision d WHERE d.sore_spot_id = s.id)`,
  );
