/** Hunts: one search for rhymes per request. A sore spot has at most one active hunt. */
import { createMapper, insert, newId, nowIso, select, selectOne, update } from '../db';
import type { HuntRow, HuntStatus } from '../rows';

const toRow = createMapper<HuntRow>();

/** A hunt is active until its proposals are in or its owner closes it. */
const ACTIVE: readonly HuntStatus[] = ['open', 'taken'];
const ACTIVE_SQL = `status IN ('open', 'taken')`;

export type NewHunt = Pick<
  HuntRow,
  'soreSpotId' | 'requestedByAccountId' | 'requestedByName' | 'world'
>;

export async function createHunt(hunt: NewHunt): Promise<HuntRow> {
  const row: HuntRow = { ...hunt, id: newId(), status: 'open', requestedAt: nowIso(), proposed: 0 };
  await insert('hunt', { ...row });
  return row;
}

export const findHunt = (id: string): Promise<HuntRow | undefined> =>
  selectOne(toRow, 'SELECT * FROM hunt WHERE id = ?', [id]);

/** The newest hunt of a sore spot, whatever its status. */
export const latestHuntOf = (soreSpotId: string): Promise<HuntRow | undefined> =>
  selectOne(toRow, 'SELECT * FROM hunt WHERE sore_spot_id = ? ORDER BY requested_at DESC LIMIT 1', [
    soreSpotId,
  ]);

/** Active hunts, oldest first: the order in which agents are handed them. */
export const activeHunts = (): Promise<HuntRow[]> =>
  select(toRow, `SELECT * FROM hunt WHERE ${ACTIVE_SQL} ORDER BY requested_at LIMIT 50`);

export const isActive = (hunt: HuntRow): boolean => ACTIVE.includes(hunt.status);

export const markTaken = (id: string, accountId?: string): Promise<number> =>
  update('hunt', { status: 'taken', takenByAccountId: accountId, takenAt: nowIso() }, { id });

export const markReported = (id: string, proposed: number): Promise<number> =>
  update('hunt', { status: 'reported', reportedAt: nowIso(), proposed }, { id });

export const markClosed = (id: string): Promise<number> =>
  update('hunt', { status: 'closed' }, { id });
