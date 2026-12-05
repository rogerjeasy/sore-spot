/**
 * Two quiet checks the board runs on reading (architecture, sections 8.3 and 9.4).
 *
 * The noisy check: a sore spot whose touches in the last 30 days were all answered "not
 * affected", above a small minimum. Its footprint probably reaches too far.
 *
 * Stale files: an approved file no change has met for a long time. It may have been renamed
 * or moved, and without a source that reports renames, only its owner can correct the path.
 */
import type { AnswerKind } from '../shared/domain';
import { DAY_MS } from '../shared/domain';

/** Fewer touches than this say nothing about noise. */
export const NOISY_MINIMUM = 5;
/** A file unseen for this long is listed for its owner to look at. */
export const STALE_DAYS = 90;
/** Waiting work older than this is listed as stale, with its age (description, 13.6). */
export const STALE_WAITING_DAYS = 30;

export const waitedDays = (since: string, now = Date.now()): number =>
  Math.max(0, Math.floor((now - new Date(since).getTime()) / DAY_MS));

export const isStaleWaiting = (since: string, now = Date.now()): boolean =>
  waitedDays(since, now) > STALE_WAITING_DAYS;

/** Every touch in the window has a current answer, and every one of them is "not affected". */
export function isNoisy(touches: number, answers: readonly AnswerKind[]): boolean {
  if (touches < NOISY_MINIMUM || answers.length < touches) return false;
  return answers.every((kind) => kind === 'not_affected');
}

export interface FileSeen {
  entryId: string;
  path: string;
  addedAt: string;
  /** The last time a change met this file. Absent when none ever has. */
  lastTouchAt?: string;
}

/** The files nobody has met since STALE_DAYS ago, counting from when they were added. */
export function staleFiles(files: readonly FileSeen[], now = Date.now()): FileSeen[] {
  const cutoff = now - STALE_DAYS * DAY_MS;
  return files.filter((file) => new Date(file.lastTouchAt ?? file.addedAt).getTime() < cutoff);
}
