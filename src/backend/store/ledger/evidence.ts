/** Evidence of deployment, recorded by name. The latest row per follow-up is current. */
import { createMapper, insert, newId, nowIso, placeholders, select } from '../db';
import type { EvidenceRow } from '../rows';

const toRow = createMapper<EvidenceRow>({ ignore: ['recency'] });

export type NewEvidence = Omit<EvidenceRow, 'id' | 'at'> & { at?: string };

export async function recordEvidence(evidence: NewEvidence): Promise<EvidenceRow> {
  const row: EvidenceRow = { ...evidence, id: newId(), at: evidence.at ?? nowIso() };
  await insert('deployment_evidence', { ...row });
  return row;
}

export async function latestEvidence(workItemIds: readonly string[]): Promise<EvidenceRow[]> {
  if (workItemIds.length === 0) return [];
  const query = `SELECT * FROM (
      SELECT e.*, ROW_NUMBER() OVER (
        PARTITION BY e.work_item_id ORDER BY e.at DESC, e.id DESC
      ) AS recency
      FROM deployment_evidence e WHERE e.work_item_id IN (${placeholders(workItemIds.length)})
    ) ranked WHERE recency = 1`;
  return select(toRow, query, [...workItemIds]);
}

/** Each work item's first production deployment on or after a day, in one world. */
export const firstDeployedSince = (world: string, since: string): Promise<EvidenceRow[]> =>
  select(
    toRow,
    `SELECT * FROM (
      SELECT e.*, ROW_NUMBER() OVER (
        PARTITION BY e.work_item_id ORDER BY e.at ASC, e.id ASC
      ) AS recency
      FROM deployment_evidence e WHERE e.world = ? AND e.state = 'successful' AND e.at >= ?
    ) ranked WHERE recency = 1`,
    [world, since],
  );
