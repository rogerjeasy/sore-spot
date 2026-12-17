/** The fields that say which pull request a bridge request is about, and who made it. */
import { asCount, asText } from './read';

/**
 * The pull request a check or an answer is about, when the companion says so: its number in
 * its repository, and the commit it was checked at. Optional: an older companion sends neither.
 * An answer given while a pull request's check waits stands for that pull request alone.
 */
export interface OnPullRequest {
  pullRequest?: number;
  /**
   * Kept with an answer and its confirmation. On an agent's pull request, or one whose maker
   * cannot be told, a new head commit after the confirmation asks again.
   */
  headSha?: string;
}

const HEAD_SHA = /^[0-9a-f]{7,64}$/;

/** The pull request and its head commit, each only when it is one. */
export function onPullRequest(raw: Record<string, unknown>): OnPullRequest {
  const pullRequest = asCount(raw.pullRequest);
  const headSha = asText(raw.headSha, 64).toLowerCase();
  return {
    ...(pullRequest ? { pullRequest } : {}),
    ...(HEAD_SHA.test(headSha) ? { headSha } : {}),
  };
}

export const byAgentOf = (value: unknown): { byAgent?: true | 'unknown' } =>
  value === true ? { byAgent: true } : value === 'unknown' ? { byAgent: 'unknown' } : {};
