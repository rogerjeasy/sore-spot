/**
 * Claims: a one-time action takes its name in a single insert before it runs. The primary
 * key makes the insert atomic, so of two requests at once exactly one goes ahead.
 */
import { insert, nowIso, remove } from '../db';

/** True for the one request that got the claim. */
export const claimOnce = (claimKey: string): Promise<boolean> =>
  insert('claim', { claimKey, at: nowIso() }, { ignoreDuplicate: true });

/** Gives a claim back when the action failed, so it can be asked for again. */
export const releaseClaim = (claimKey: string): Promise<number> => remove('claim', { claimKey });
