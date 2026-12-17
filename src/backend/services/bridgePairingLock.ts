/**
 * The list of pairings is one stored value, changed by one admin at a time: a lock, written
 * only if absent, held for as long as a change reads and writes it.
 */
import { randomBytes } from 'node:crypto';
import { kvs } from '@forge/kvs';
import { UserError } from './workItems';

const LOCK_KEY = 'bridge-pairings-lock';
/** Long enough for one change; a holder that dies frees the lock when it runs out. */
const LOCK_SECONDS = 30;
/**
 * A holder frees the lock itself only this soon after taking it: well inside its time, so the
 * lock cannot have run out and been taken by another change. Later, it lets the lock run out.
 */
const RELEASE_WITHIN_MS = (LOCK_SECONDS - 10) * 1000;
const LOCK_TRIES = 20;
const LOCK_WAIT_MS = 100;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** True when the lock was taken; false when another change holds it. */
async function takeLock(token: string): Promise<boolean> {
  try {
    await kvs.set(LOCK_KEY, token, {
      keyPolicy: 'FAIL_IF_EXISTS',
      ttl: { value: LOCK_SECONDS, unit: 'SECONDS' },
    });
    return true;
  } catch (error) {
    if ((await kvs.get(LOCK_KEY)) !== undefined) return false;
    throw error;
  }
}

/**
 * The list of pairings is one stored value: each change reads it, changes it and writes it
 * back. Two admins at once would each write back their own copy and one change would be lost,
 * so a change holds a lock, written only if absent, for as long as it reads and writes.
 */
export async function changePairings<T>(change: () => Promise<T>): Promise<T> {
  const token = randomBytes(8).toString('hex');
  for (let tries = 0; !(await takeLock(token)); tries += 1) {
    if (tries >= LOCK_TRIES)
      throw new UserError('Another change to the pairings is being saved. Try again in a moment.');
    await pause(LOCK_WAIT_MS);
  }
  const takenAt = Date.now();
  try {
    return await change();
  } finally {
    await releaseLock(token, takenAt);
  }
}

/**
 * Frees the lock, if it is still this holder's. Forge's key-value store has no delete-if-equal,
 * so reading the token and deleting the key are two calls: had the lock run out between them
 * and another change taken it, the delete would free that change's lock. So the holder frees it
 * only well inside its time (RELEASE_WITHIN_MS), when it cannot have run out; a change that
 * took longer leaves it to run out by itself, and the next change waits a few seconds more.
 * What is left is the store's own clock running far ahead of this one's.
 */
async function releaseLock(token: string, takenAt: number): Promise<void> {
  if (Date.now() - takenAt >= RELEASE_WITHIN_MS) return;
  if ((await kvs.get(LOCK_KEY)) === token) await kvs.delete(LOCK_KEY);
}
