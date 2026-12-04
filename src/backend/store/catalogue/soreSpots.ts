/** Sore spots: the record of one incident on the code it concerns. */
import type { SoreSpotState, World } from '../../../shared/domain';
import { createMapper, insert, placeholders, remove, select, selectOne, update } from '../db';
import type { SoreSpotRow, SoreSpotWithState } from '../rows';

const BOOLEANS = ['isMajor', 'hasSecurityLevel'] as const;
const toRow = createMapper<SoreSpotRow>({ booleans: BOOLEANS });
const toRowWithState = createMapper<SoreSpotWithState>({ booleans: BOOLEANS });

/** A sore spot's state is its latest transition. There is no other state field. */
const WITH_STATE = `
  SELECT s.*, t.state AS state, t.at AS state_at
  FROM sore_spot s
  JOIN transition t ON t.sore_spot_id = s.id
   AND t.seq = (SELECT MAX(seq) FROM transition WHERE sore_spot_id = s.id)`;

/** Returns false when the incident already has a sore spot. One incident, one sore spot. */
export const createSoreSpot = (row: SoreSpotRow): Promise<boolean> =>
  insert('sore_spot', { ...row }, { ignoreDuplicate: true });

export const findSoreSpot = (id: string): Promise<SoreSpotWithState | undefined> =>
  selectOne(toRowWithState, `${WITH_STATE} WHERE s.id = ?`, [id]);

export const findSoreSpotByIncident = (incidentId: string): Promise<SoreSpotRow | undefined> =>
  selectOne(toRow, 'SELECT * FROM sore_spot WHERE incident_id = ?', [incidentId]);

export async function findSoreSpots(ids: readonly string[]): Promise<SoreSpotWithState[]> {
  if (ids.length === 0) return [];
  return select(toRowWithState, `${WITH_STATE} WHERE s.id IN (${placeholders(ids.length)})`, [
    ...ids,
  ]);
}

export interface SoreSpotFilter {
  world?: World;
  states?: readonly SoreSpotState[];
}

export function listSoreSpots(filter: SoreSpotFilter = {}): Promise<SoreSpotWithState[]> {
  const conditions: string[] = [];
  const params: string[] = [];
  if (filter.world) {
    conditions.push('s.world = ?');
    params.push(filter.world);
  }
  if (filter.states?.length) {
    conditions.push(`t.state IN (${placeholders(filter.states.length)})`);
    params.push(...filter.states);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return select(toRowWithState, `${WITH_STATE} ${where} ORDER BY s.occurred_at DESC`, params);
}

export type SoreSpotChanges = Partial<
  Pick<
    SoreSpotRow,
    | 'audience'
    | 'stopgap'
    | 'team'
    | 'incidentTitle'
    | 'priorityName'
    | 'isMajor'
    | 'ownerAccountId'
    | 'ownerName'
    | 'resolvedAt'
  >
>;

export const updateSoreSpot = (id: string, changes: SoreSpotChanges): Promise<number> =>
  update('sore_spot', changes, { id });

export const removeSoreSpotsOfWorld = (world: World): Promise<number> =>
  remove('sore_spot', { world });
