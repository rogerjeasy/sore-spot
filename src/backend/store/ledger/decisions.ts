/** Decisions: what a named person decided. Every one carries a name and a date. */
import { createMapper, insert, newId, nowIso, select } from '../db';
import type { DecisionRow } from '../rows';

const toRow = createMapper<DecisionRow>({ json: ['detail'] });

export type NewDecision = Omit<DecisionRow, 'id' | 'at'> & { at?: string };

export async function recordDecision(decision: NewDecision): Promise<DecisionRow> {
  const row: DecisionRow = { ...decision, id: newId(), at: decision.at ?? nowIso() };
  await insert('decision', { ...row });
  return row;
}

export const listDecisions = (soreSpotId: string): Promise<DecisionRow[]> =>
  select(toRow, 'SELECT * FROM decision WHERE sore_spot_id = ? ORDER BY at', [soreSpotId]);
