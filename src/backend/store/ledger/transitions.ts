/** Transitions: every change of a sore spot's state, with what the rule saw. */
import type { SoreSpotState } from '../../../shared/domain';
import { createMapper, insert, newId, nowIso, select, selectOne } from '../db';
import type { TransitionCause, TransitionRow } from '../rows';

const toRow = createMapper<TransitionRow>({ json: ['evidence'] });

export const latestTransition = (soreSpotId: string): Promise<TransitionRow | undefined> =>
  selectOne(toRow, 'SELECT * FROM transition WHERE sore_spot_id = ? ORDER BY seq DESC LIMIT 1', [
    soreSpotId,
  ]);

export const listTransitions = (soreSpotId: string): Promise<TransitionRow[]> =>
  select(toRow, 'SELECT * FROM transition WHERE sore_spot_id = ? ORDER BY seq', [soreSpotId]);

export interface NewTransition {
  soreSpotId: string;
  state: SoreSpotState;
  cause: TransitionCause;
  evidence: unknown;
  at?: string;
}

/**
 * Appends a transition after the latest one. If another writer got there first, the
 * sequence number collides, nothing is written, and the caller's evaluation simply
 * runs again on the next event or pulse. Returns the row when it was written.
 */
export async function appendTransition(next: NewTransition): Promise<TransitionRow | undefined> {
  const latest = await latestTransition(next.soreSpotId);
  if (latest?.state === next.state) return undefined;
  const row: TransitionRow = {
    id: newId(),
    soreSpotId: next.soreSpotId,
    seq: (latest?.seq ?? 0) + 1,
    state: next.state,
    cause: next.cause,
    evidence: next.evidence,
    at: next.at ?? nowIso(),
  };
  const written = await insert('transition', { ...row }, { ignoreDuplicate: true });
  return written ? row : undefined;
}
