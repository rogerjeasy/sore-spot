/**
 * What follows a change of state (architecture, section 7.6). Healing is one transition;
 * its effects are separate jobs, each safe to run twice. The card stopping and the line
 * for agents lifting need no work at all: the check reads the state.
 */
import { agentAssigneeOf } from './agentAssignee';
import { formatDayMonth, personName } from '../../shared/format';
import { SENTENCE } from '../../shared/words';
import { enqueue } from '../jobs/queue';
import { listReleasedBy, listWaitingFor, recordWaitingEntry } from '../store/ledger/waiting';
import type { TransitionRow, WaitingEntryRow } from '../store/rows';
import { requestChange } from '../writer/effects';
import type { FollowUp } from './followUps';

export const SIGNATURE = '— Sore Spot';

function goAheadLines(followUp: FollowUp): string[] {
  const { evidence, verdict } = followUp.evaluation;
  const key = followUp.item.itemKey;
  if (verdict !== 'deployed' || !evidence)
    return [`${key} is done. This work can go ahead.`, SIGNATURE];
  // A change record is read, not watched: its own words say which deployment reached production.
  if (evidence.kind === 'E5')
    return [`${key} is in production. This work can go ahead.`, `${evidence.readHow}.`, SIGNATURE];
  // A pipeline's report names the pipeline and its run, never a person.
  if (evidence.kind === 'E6')
    return [
      `${key} was deployed to production on ${formatDayMonth(evidence.at)}. This work can go ahead.`,
      `${evidence.readHow}.`,
      SIGNATURE,
    ];
  const byHand = evidence.kind === 'E3' && evidence.by;
  const how = byHand
    ? `${SENTENCE.byHand} by ${personName(evidence.by)}, ${SENTENCE.testPipeline}.`
    : '';
  return [
    `${key} was deployed on ${formatDayMonth(evidence.at)}. This work can go ahead.`,
    how,
    SIGNATURE,
  ];
}

const stopLines = (followUp: FollowUp): string[] => [
  `The deployment of ${followUp.item.itemKey} was rolled back. This work should stop until it is deployed again.`,
  SIGNATURE,
];

const pair = (entry: WaitingEntryRow) => ({
  blockedId: entry.workItemId,
  blockerId: entry.followUpId,
});

export interface Release {
  /** What the waiting work item is told, signed. */
  lines: string[];
  /** Names the fact behind the release, so it is written once however often it runs. */
  cause: string;
  /** The transition or decision the release follows from. */
  ref: string;
}

/** Tells one waiting work item that it can go ahead, and takes it off the waiting list. */
export async function releaseEntry(entry: WaitingEntryRow, release: Release): Promise<void> {
  const { id: _id, at: _at, ...kept } = entry;
  await recordWaitingEntry({ ...kept, kind: 'released', ref: release.ref });
  // An agent assigned the waiting work is addressed by name: Sore Spot can signal it, but
  // cannot start its session (constraint C22).
  const mention = await agentAssigneeOf(entry.workItemId);
  await requestChange(
    { kind: 'comment', issueId: entry.workItemId, lines: release.lines, mention },
    release.cause,
  );
  await requestChange({ kind: 'unlink_waiting', ...pair(entry) }, release.cause);
}

/**
 * What a release or a hold follows from: the transition when the sore spot changed state,
 * otherwise the follow-up's own shipping (or rollback), named by the follow-up.
 */
const refOf = (followUp: FollowUp, transition?: TransitionRow): string =>
  transition?.id ?? `follow-up:${followUp.item.id}`;

/** Names the shipping or the rollback, so each is written once however often it is read. */
const momentOf = (followUp: FollowUp, transition?: TransitionRow): string =>
  `${followUp.item.id}:${followUp.evaluation.evidence?.at ?? followUp.evaluation.doneAt ?? refOf(followUp, transition)}`;

const release = (entry: WaitingEntryRow, followUp: FollowUp, transition?: TransitionRow) =>
  releaseEntry(entry, {
    lines: goAheadLines(followUp),
    cause: `go:${momentOf(followUp, transition)}`,
    ref: refOf(followUp, transition),
  });

/** A rollback reverses the release: the work that was told to go ahead is told to stop. */
async function holdAgain(
  entry: WaitingEntryRow,
  followUp: FollowUp,
  transition?: TransitionRow,
): Promise<void> {
  const { id: _id, at: _at, ...kept } = entry;
  await recordWaitingEntry({ ...kept, kind: 'added', ref: refOf(followUp, transition) });
  const cause = `stop:${momentOf(followUp, transition)}`;
  await requestChange(
    { kind: 'comment', issueId: entry.workItemId, lines: stopLines(followUp) },
    cause,
  );
  await requestChange({ kind: 'link_waiting', ...pair(entry) }, cause);
}

const uniqueByItem = (followUps: readonly FollowUp[]): FollowUp[] => [
  ...new Map(followUps.map((followUp) => [followUp.item.id, followUp])).values(),
];

export async function refreshJiraCopies(
  followUps: readonly Pick<FollowUp, 'item'>[],
  waiting: readonly WaitingEntryRow[],
): Promise<void> {
  const followUpIds = followUps.map((followUp) => followUp.item.id);
  const touchedIds = [...followUpIds, ...waiting.map((entry) => entry.workItemId)];
  await enqueue({ type: 'fields', followUpIds });
  await enqueue({ type: 'mark', issueIds: [...new Set(touchedIds)] });
}

/**
 * Work waits for one follow-up, not for the whole sore spot: it is told to go ahead as soon
 * as the follow-up it waits for counts as shipped (done, and deployed if it has code), even
 * while another follow-up keeps the sore spot open.
 */
async function releaseShipped(
  followUps: readonly FollowUp[],
  transition?: TransitionRow,
): Promise<WaitingEntryRow[]> {
  const released: WaitingEntryRow[] = [];
  for (const followUp of followUps.filter((each) => each.evaluation.counts)) {
    const waiting = await listWaitingFor(followUp.item.id);
    for (const entry of waiting) await release(entry, followUp, transition);
    released.push(...waiting);
  }
  return released;
}

/** Work that left the list because it ended on its own was not released by a shipping. */
const releasedByShipping = (entry: WaitingEntryRow): boolean => !entry.ref.startsWith('ended:');

/** A rolled-back follow-up takes back the go-ahead it gave, whatever the sore spot's state. */
async function holdRolledBack(
  followUps: readonly FollowUp[],
  transition?: TransitionRow,
): Promise<WaitingEntryRow[]> {
  const held: WaitingEntryRow[] = [];
  for (const followUp of followUps.filter((each) => each.evaluation.verdict === 'rolled_back')) {
    const released = (await listReleasedBy(followUp.item.id)).filter(releasedByShipping);
    for (const entry of released) await holdAgain(entry, followUp, transition);
    held.push(...released);
  }
  return held;
}

/**
 * Runs at every evaluation of a sore spot, after any transition: waiting work is released by
 * the follow-up it waits for, and held again when that follow-up's deployment is rolled back.
 * A healing whose effects were cut short is finished here too. With nothing to move, it reads
 * one list per shipped or rolled-back follow-up and writes nothing.
 */
export async function settleWaiting(
  followUps: readonly FollowUp[],
  transition?: TransitionRow,
): Promise<void> {
  const unique = uniqueByItem(followUps);
  const moved = [
    ...(await releaseShipped(unique, transition)),
    ...(await holdRolledBack(unique, transition)),
  ];
  // A change of state always refreshes the follow-ups' copies; otherwise only what moved.
  if (!transition && moved.length === 0) return;
  const touched = transition
    ? unique
    : unique.filter((followUp) => moved.some((entry) => entry.followUpId === followUp.item.id));
  await refreshJiraCopies(touched, moved);
}
