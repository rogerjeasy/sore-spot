/**
 * What the first-week steps on Start here read from the site's own records: approved files that
 * were proposed, backfill's traces, and an agent's first check. Reads only; nothing is stored.
 */
import { createMapper, limitTo, select } from '../db';

const toCount = createMapper<{ count: number }>();
const toId = createMapper<{ id: string }>();

/** Proposed files on this site's own sore spots that a person approved. */
async function filesApproved(): Promise<number> {
  const rows = await select(
    toCount,
    `SELECT COUNT(*) AS count FROM footprint_entry f JOIN sore_spot s ON s.id = f.sore_spot_id
      WHERE s.world = 'real' AND f.status = 'approved' AND f.source IN ('agent', 'pull_request')`,
  );
  return Number(rows[0]?.count ?? 0);
}

const any = async (query: string, params: string[]): Promise<boolean> =>
  (await select(toId, `${query}${limitTo(1)}`, params)).length > 0;

/** Backfill ran: past commits proposed a file, or counted as a hit, on this site. */
export const backfillRan = async (): Promise<boolean> =>
  (await any(
    `SELECT f.id FROM footprint_entry f JOIN sore_spot s ON s.id = f.sore_spot_id
      WHERE s.world = 'real' AND f.reason LIKE ?`,
    ['past commits naming %'],
  )) || any(`SELECT id FROM touch WHERE world = 'real' AND surface = ?`, ['history']);

/** A coding agent checked a change, or reported files, on this site. */
const agentUsed = async (): Promise<boolean> =>
  (await any(`SELECT id FROM touch WHERE world = 'real' AND actor_kind = ?`, ['agent'])) ||
  any(
    `SELECT f.id FROM footprint_entry f JOIN sore_spot s ON s.id = f.sore_spot_id
      WHERE s.world = 'real' AND f.source = ?`,
    ['agent'],
  );

export interface FirstWeekRecords {
  filesApproved: number;
  backfillRan: boolean;
  agentUsed: boolean;
}

export async function readFirstWeekRecords(): Promise<FirstWeekRecords> {
  const [approved, backfill, agent] = await Promise.all([
    filesApproved(),
    backfillRan(),
    agentUsed(),
  ]);
  return { filesApproved: approved, backfillRan: backfill, agentUsed: agent };
}
