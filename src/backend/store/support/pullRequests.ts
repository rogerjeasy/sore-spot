/**
 * The pull request whose check is waiting for an answer on a work item, "owner/name#12". An
 * answer given in Jira, or an agent's answer confirmed there, while it waits is bound to it:
 * another pull request named after the same work item is asked again.
 */
import { kvs } from '@forge/kvs';

const keyOf = (workItemId: string): string => `pull-request-waiting:${workItemId}`;

/** A pull request is not left waiting for ever: a month, as long as anything Sore Spot counts. */
const KEEP_SECONDS = 30 * 24 * 60 * 60;

/**
 * Notes a pull request's check: waiting for an answer, it becomes the one; passing, it stops
 * being the one, if it still is.
 */
export async function notePullRequest(
  workItemId: string,
  pullRequest: string,
  waiting: boolean,
): Promise<void> {
  const key = keyOf(workItemId);
  try {
    if (waiting) await kvs.set(key, pullRequest, { ttl: { value: KEEP_SECONDS, unit: 'SECONDS' } });
    else if ((await kvs.get<string>(key)) === pullRequest) await kvs.delete(key);
  } catch (error) {
    // The check's result stands; only the next answer's binding is lost.
    console.error('pull request note not kept', error instanceof Error ? error.message : error);
  }
}

/**
 * The pull request whose check waits on this work item, if one does. A note that cannot be read
 * binds nothing: the answer stands for any pull request, as it did before notes were kept.
 */
export async function pullRequestWaiting(workItemId: string): Promise<string | undefined> {
  try {
    return (await kvs.get<string>(keyOf(workItemId))) ?? undefined;
  } catch {
    return undefined;
  }
}
