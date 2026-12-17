/**
 * The pull requests whose checks wait for an answer on a work item, each "owner/name#12". An
 * answer given in Jira, or an agent's answer confirmed there, while one waits is bound to it:
 * another pull request named after the same work item is asked again. Several may wait at once,
 * so each has its own note, with its own time to live; the person then says which one an
 * answer is for (services/pullRequestBinding.ts).
 *
 * A note that cannot be read or kept is an error, never "none waiting": an answer bound to
 * nothing stands for every pull request of the work item.
 */
import { kvs, WhereConditions } from '@forge/kvs';

const prefixOf = (workItemId: string): string => `pr-waiting:${workItemId}:`;
/** A key holds no "/" or "#": the pull request is written in base64url, which it may. */
const keyOf = (workItemId: string, pullRequest: string): string =>
  `${prefixOf(workItemId)}${Buffer.from(pullRequest).toString('base64url')}`;
/** Before the set, one note per work item, which the last waiting check overwrote. */
const oldKeyOf = (workItemId: string): string => `pull-request-waiting:${workItemId}`;

/** A pull request is not left waiting for ever: a month, as long as anything Sore Spot counts. */
const KEEP_SECONDS = 30 * 24 * 60 * 60;
const PAGE = 100;
/** More pull requests than this waiting on one work item is not read as fewer. */
const MAX_PAGES = 5;

/** A pull request whose check waits, and the head commit it was last checked at. */
export interface WaitingPullRequest {
  pullRequest: string;
  headSha?: string;
}

interface Note extends WaitingPullRequest {
  /** When the note lapses, should the store still list it. */
  until: string;
}

/**
 * Notes a pull request's check: waiting for an answer, it joins the work item's waiting pull
 * requests; passing, it leaves them. A failure is thrown, so the check fails rather than leave
 * an answer unbound.
 */
export async function notePullRequest(
  workItemId: string,
  pullRequest: string,
  waiting: boolean,
  headSha?: string,
): Promise<void> {
  const key = keyOf(workItemId, pullRequest);
  if (waiting) {
    const until = new Date(Date.now() + KEEP_SECONDS * 1000).toISOString();
    const note: Note = { pullRequest, until, ...(headSha ? { headSha } : {}) };
    await kvs.set(key, note, { ttl: { value: KEEP_SECONDS, unit: 'SECONDS' } });
    return;
  }
  await kvs.delete(key);
  if ((await kvs.get<string>(oldKeyOf(workItemId))) === pullRequest)
    await kvs.delete(oldKeyOf(workItemId));
}

const isNote = (value: unknown): value is Note =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Note).pullRequest === 'string' &&
  typeof (value as Note).until === 'string';

async function notesOf(workItemId: string): Promise<Note[]> {
  const notes: Note[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    let query = kvs
      .query()
      .where('key', WhereConditions.beginsWith(prefixOf(workItemId)))
      .limit(PAGE);
    if (cursor) query = query.cursor(cursor);
    const { results, nextCursor } = await query.getMany<unknown>();
    notes.push(...results.map((result) => result.value).filter(isNote));
    if (!nextCursor) return notes;
    cursor = nextCursor;
  }
  throw new Error('More pull requests wait on this work item than can be read.');
}

/**
 * Every pull request whose check waits on this work item, none twice, each with the head commit
 * it was last checked at when known. Throws when they cannot be read.
 */
export async function waitingNotes(workItemId: string): Promise<WaitingPullRequest[]> {
  const [notes, old] = await Promise.all([
    notesOf(workItemId),
    kvs.get<unknown>(oldKeyOf(workItemId)),
  ]);
  const now = new Date().toISOString();
  const waiting = new Map<string, WaitingPullRequest>();
  if (typeof old === 'string' && old) waiting.set(old, { pullRequest: old });
  for (const note of notes.filter((each) => each.until > now))
    waiting.set(note.pullRequest, {
      pullRequest: note.pullRequest,
      ...(typeof note.headSha === 'string' ? { headSha: note.headSha } : {}),
    });
  return [...waiting.values()];
}

/** Every pull request whose check waits on this work item, none twice. Throws when unreadable. */
export async function pullRequestsWaiting(workItemId: string): Promise<string[]> {
  return (await waitingNotes(workItemId)).map((note) => note.pullRequest);
}
