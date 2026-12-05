/**
 * Effects: the changes Sore Spot makes in Jira because of a fact in the ledger.
 * An effect is requested only after its cause is recorded, and recorded when done.
 * A failed change in Jira never undoes a fact in the ledger.
 */
import { createMapper, execute, insert, limitTo, newId, nowIso, select, selectOne } from '../db';
import type { EffectRow } from '../rows';

const toRow = createMapper<EffectRow>({ json: ['detail'] });
const MAX_ERROR_LENGTH = 500;

export interface NewEffect {
  kind: string;
  /** What it was and what caused it. The same key never runs twice. */
  dedupeKey: string;
  issueId?: string;
  detail?: unknown;
}

/** Returns the effect's id, or undefined when the same effect was already requested. */
export async function requestEffect(effect: NewEffect): Promise<string | undefined> {
  const id = newId();
  const row = { ...effect, id, status: 'pending', attempts: 0, createdAt: nowIso() };
  const written = await insert('effect', row, { ignoreDuplicate: true });
  return written ? id : undefined;
}

export const findEffect = (id: string): Promise<EffectRow | undefined> =>
  selectOne(toRow, 'SELECT * FROM effect WHERE id = ?', [id]);

export const markEffectDone = (id: string): Promise<number> =>
  execute("UPDATE effect SET status = 'done', done_at = ?, attempts = attempts + 1 WHERE id = ?", [
    nowIso(),
    id,
  ]);

export const markEffectFailed = (id: string, error: string): Promise<number> =>
  execute('UPDATE effect SET attempts = attempts + 1, last_error = ? WHERE id = ?', [
    error.slice(0, MAX_ERROR_LENGTH),
    id,
  ]);

/** What the board lists as pending, and what the sweep retries. */
export const listPendingEffects = (limit = 100): Promise<EffectRow[]> =>
  select(
    toRow,
    `SELECT * FROM effect WHERE status = 'pending' ORDER BY created_at${limitTo(limit)}`,
  );

/** True when Sore Spot tried to write this kind of change to the work item, and could not. */
export async function hasFailedEffect(kind: string, issueId: string): Promise<boolean> {
  const row = await selectOne(
    toRow,
    "SELECT * FROM effect WHERE kind = ? AND issue_id = ? AND status = 'failed' LIMIT 1",
    [kind, issueId],
  );
  return row !== undefined;
}
