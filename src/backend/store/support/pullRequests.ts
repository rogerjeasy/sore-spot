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
  /** Of a check sent in batches: which batches of one head commit have passed since one failed. */
  passed?: { headSha: string; batches: number[] };
  /** Head commits a later one replaced, oldest first: a run still at one of them is behind. */
  superseded?: string[];
}

/** How many replaced heads a note remembers. */
const MAX_SUPERSEDED = 20;

/** The replaced heads once `headSha` is recorded: the head it replaces joins them. */
function supersededAfter(note: Note | undefined, headSha: string | undefined): string[] {
  const superseded = note?.superseded ?? [];
  const before = note?.headSha;
  if (!before || !headSha || before === headSha) return superseded;
  return [...superseded.filter((each) => each !== before), before].slice(-MAX_SUPERSEDED);
}

/**
 * Notes a pull request's check: waiting for an answer, it joins the work item's waiting pull
 * requests; passing, it leaves them. A check at a head commit a later one replaced changes
 * nothing. A failure is thrown, so the check fails rather than leave an answer unbound.
 */
export async function notePullRequest(
  workItemId: string,
  pullRequest: string,
  waiting: boolean,
  headSha?: string,
): Promise<void> {
  const key = keyOf(workItemId, pullRequest);
  const held = await kvs.get<unknown>(key);
  const note = isNote(held) ? held : undefined;
  const superseded = note?.superseded ?? [];
  // Two runs on one pull request: the one still at a replaced head is behind. Its wait loop
  // asking again neither takes the newer head's place nor takes the pull request off the list.
  if (headSha && superseded.includes(headSha)) return;
  if (!waiting) return clear(workItemId, pullRequest);
  const replaced = supersededAfter(note, headSha);
  const until = new Date(Date.now() + KEEP_SECONDS * 1000).toISOString();
  const next: Note = {
    pullRequest,
    until,
    ...(headSha ? { headSha } : {}),
    ...(replaced.length ? { superseded: replaced } : {}),
  };
  await kvs.set(key, next, { ttl: { value: KEEP_SECONDS, unit: 'SECONDS' } });
}

/** Takes the pull request off the list, and the one note kept before the set if it is this one. */
async function clear(workItemId: string, pullRequest: string): Promise<void> {
  await kvs.delete(keyOf(workItemId, pullRequest));
  if ((await kvs.get<string>(oldKeyOf(workItemId))) === pullRequest)
    await kvs.delete(oldKeyOf(workItemId));
}

/**
 * One batch of a check sent in several passed. The pull request leaves the waiting list only
 * when the final batch of a head commit passes and every batch of that head passed since one
 * last failed (a failing batch writes the note afresh). Otherwise the note keeps its own time to
 * live. Nothing waiting: nothing is written.
 */
export async function notePassingBatch(
  workItemId: string,
  pullRequest: string,
  headSha: string,
  batch: { index: number; count: number },
): Promise<void> {
  const key = keyOf(workItemId, pullRequest);
  const note = await kvs.get<unknown>(key);
  if (!isNote(note)) return;
  const before = note.passed?.headSha === headSha ? note.passed.batches : [];
  const batches = [...new Set([...before, batch.index])].sort((a, b) => a - b);
  const all = Array.from({ length: batch.count }, (_, index) => index + 1);
  if (batch.index === batch.count && all.every((each) => batches.includes(each)))
    return clear(workItemId, pullRequest);
  const left = Math.floor((Date.parse(note.until) - Date.now()) / 1000);
  if (left <= 0) return;
  await kvs.set(key, { ...note, passed: { headSha, batches } } satisfies Note, {
    ttl: { value: left, unit: 'SECONDS' },
  });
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
