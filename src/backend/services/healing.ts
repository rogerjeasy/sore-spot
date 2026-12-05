/**
 * What follows a change of state (architecture, section 7.6). Healing is one transition;
 * its effects are separate jobs, each safe to run twice. The card stopping and the line
 * for agents lifting need no work at all: the check reads the state.
 */
import { agentAssigneeOf } from './agentAssignee';
import { formatDayMonth, personName } from '../../shared/format';
import { SENTENCE } from '../../shared/words';
import { enqueue } from '../jobs/queue';
import { latestTransition } from '../store/ledger/transitions';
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

const release = (entry: WaitingEntryRow, followUp: FollowUp, transition: TransitionRow) =>
  releaseEntry(entry, {
    lines: goAheadLines(followUp),
    cause: `go:${followUp.evaluation.evidence?.at ?? transition.id}`,
    ref: transition.id,
  });

/** A rollback reverses the release: the work that was told to go ahead is told to stop. */
async function holdAgain(
  entry: WaitingEntryRow,
  followUp: FollowUp,
  transition: TransitionRow,
): Promise<void> {
  const { id: _id, at: _at, ...kept } = entry;
  await recordWaitingEntry({ ...kept, kind: 'added', ref: transition.id });
  const cause = `stop:${transition.id}`;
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

export async function afterHealing(
  transition: TransitionRow,
  followUps: readonly FollowUp[],
): Promise<void> {
  const counted = uniqueByItem(followUps).filter((followUp) => followUp.evaluation.counts);
  const released: WaitingEntryRow[] = [];
  for (const followUp of counted) {
    const waiting = await listWaitingFor(followUp.item.id);
    for (const entry of waiting) await release(entry, followUp, transition);
    released.push(...waiting);
  }
  await refreshJiraCopies(counted, released);
}

/**
 * A healing whose effects were cut short is finished at the next evaluation: work still
 * waiting for a follow-up that counts is told to go ahead. With nothing waiting, this
 * reads one list per follow-up and writes nothing.
 */
export async function finishHealing(
  soreSpotId: string,
  followUps: readonly FollowUp[],
): Promise<void> {
  const counted = uniqueByItem(followUps).filter((followUp) => followUp.evaluation.counts);
  const waiting = await Promise.all(counted.map((followUp) => listWaitingFor(followUp.item.id)));
  if (waiting.flat().length === 0) return;
  const transition = await latestTransition(soreSpotId);
  if (transition?.state === 'healed') await afterHealing(transition, followUps);
}

export async function afterReopening(
  transition: TransitionRow,
  followUps: readonly FollowUp[],
): Promise<void> {
  const rolledBack = uniqueByItem(followUps).filter(
    (followUp) => followUp.evaluation.verdict === 'rolled_back',
  );
  const held: WaitingEntryRow[] = [];
  for (const followUp of rolledBack) {
    const released = await listReleasedBy(followUp.item.id);
    for (const entry of released) await holdAgain(entry, followUp, transition);
    held.push(...released);
  }
  await refreshJiraCopies(rolledBack, held);
}
