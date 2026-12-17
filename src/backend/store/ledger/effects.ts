/**
 * Effects: the changes Sore Spot makes in Jira because of a fact in the ledger.
 * An effect is requested only after its cause is recorded, and recorded when done.
 * A failed change in Jira never undoes a fact in the ledger.
 *
 * An effect is pending, then running under one claim, then done. A run that fails puts it
 * back to pending, and after MAX_EFFECT_ATTEMPTS tries it is failed for good: the board
 * shows it to a Jira admin and nothing retries it.
 */
import { createMapper, execute, insert, limitTo, newId, nowIso, select, selectOne } from '../db';
import type { EffectRow } from '../rows';

const toRow = createMapper<EffectRow>({ json: ['detail'] });
const MAX_ERROR_LENGTH = 500;
/** Tries before an effect is failed for good: the queue's, retried after a delay, and the sweep's. */
export const MAX_EFFECT_ATTEMPTS = 5;
/** A claim older than this belongs to a run that died: the effect may be claimed again. */
const STALE_CLAIM_MS = 15 * 60 * 1000;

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

const staleBefore = (now: Date): string => new Date(now.getTime() - STALE_CLAIM_MS).toISOString();

/** Who may run an effect now: a pending one, or one whose run died holding its claim. */
const CLAIMABLE = "(status = 'pending' OR (status = 'running' AND claimed_at < ?))";

/**
 * Takes the one claim on an effect, in a single statement, so a queued job and the sweep
 * never both write the same comment. True when this caller holds the claim.
 */
export async function claimEffect(id: string, now = new Date()): Promise<boolean> {
  const claimed = await execute(
    `UPDATE effect SET status = 'running', claimed_at = ? WHERE id = ? AND ${CLAIMABLE}`,
    [now.toISOString(), id, staleBefore(now)],
  );
  return claimed === 1;
}

export const markEffectDone = (id: string): Promise<number> =>
  execute("UPDATE effect SET status = 'done', done_at = ?, attempts = attempts + 1 WHERE id = ?", [
    nowIso(),
    id,
  ]);

/** Back to pending for the next try, or failed for good on the last one. */
export const markEffectFailed = (id: string, error: string): Promise<number> =>
  // The status is set first, so it reads the attempts before this one is added.
  execute(
    "UPDATE effect SET status = CASE WHEN attempts + 1 >= ? THEN 'failed' ELSE 'pending' END, " +
      'attempts = attempts + 1, last_error = ? WHERE id = ?',
    [MAX_EFFECT_ATTEMPTS, error.slice(0, MAX_ERROR_LENGTH), id],
  );

/**
 * Failed for good at once: Jira's answer will not change by asking again, such as a site with
 * outgoing email off. `tried` is false when Jira was not asked at all.
 */
export const giveUpEffect = (id: string, error: string, tried = true): Promise<number> =>
  execute(
    `UPDATE effect SET status = 'failed', attempts = attempts + ${tried ? 1 : 0}, last_error = ? WHERE id = ?`,
    [error.slice(0, MAX_ERROR_LENGTH), id],
  );

/** What the sweep retries: pending effects, and running ones whose run died. Never failed. */
export const listPendingEffects = (limit = 100, now = new Date()): Promise<EffectRow[]> =>
  select(toRow, `SELECT * FROM effect WHERE ${CLAIMABLE} ORDER BY created_at${limitTo(limit)}`, [
    staleBefore(now),
  ]);

/** What the board lists: every effect tried and not yet written, failed for good included. */
export const listUnwrittenEffects = (limit = 100): Promise<EffectRow[]> =>
  select(
    toRow,
    `SELECT * FROM effect WHERE status <> 'done' AND attempts > 0 ORDER BY created_at${limitTo(limit)}`,
  );

/** True when Sore Spot tried to write this kind of change to the work item, and could not. */
export async function hasFailedEffect(kind: string, issueId: string): Promise<boolean> {
  const row = await selectOne(
    toRow,
    "SELECT * FROM effect WHERE kind = ? AND issue_id = ? AND status <> 'done' AND attempts > 0 LIMIT 1",
    [kind, issueId],
  );
  return row !== undefined;
}
