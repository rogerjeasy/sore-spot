/**
 * The waiting list, as an answer moves it: a "waiting" answer puts its work item on the
 * follow-up's list, and a changed answer takes it off. Jira's own link shows the wait.
 */
import { currentAnswersOfChange } from '../store/ledger/answers';
import { listWaitingOf, recordWaitingEntry } from '../store/ledger/waiting';
import type { AnswerRow, SoreSpotWithState } from '../store/rows';
import { requestChange } from '../writer/effects';
import { changeKeyOf } from './changes';
import type { NamedWorkItem } from './workItems';

export interface WaitingChange {
  answer: AnswerRow;
  change: NamedWorkItem;
  soreSpot: SoreSpotWithState;
}

/** The work item joins the follow-up's waiting list, and Jira's own link shows the wait. */
async function joinWaitingList(
  { answer, change, soreSpot }: WaitingChange,
  followUpId: string,
): Promise<void> {
  const pair = { blockedId: change.item.id, blockerId: followUpId };
  await recordWaitingEntry({
    workItemId: change.item.id,
    workItemKey: change.item.itemKey,
    workItemTitle: change.item.title,
    followUpId,
    soreSpotId: soreSpot.id,
    kind: 'added',
    ref: answer.id,
    line: answer.line,
    world: soreSpot.world,
  });
  await requestChange({ kind: 'link_waiting', ...pair }, answer.id);
}

/** A changed answer takes the work item off the list it was on. */
async function leaveWaitingList(
  { answer, change, soreSpot }: WaitingChange,
  followUpId: string,
): Promise<void> {
  const pair = { blockedId: change.item.id, blockerId: followUpId };
  await recordWaitingEntry({
    workItemId: change.item.id,
    workItemKey: change.item.itemKey,
    workItemTitle: change.item.title,
    followUpId,
    soreSpotId: soreSpot.id,
    kind: 'released',
    ref: answer.id,
    world: soreSpot.world,
  });
  await requestChange({ kind: 'unlink_waiting', ...pair }, answer.id);
}

/**
 * The waiting list follows the answer that is current once this one is written, read again
 * now, not the answer read before writing: two answers given at once each read the same one
 * before them, and the later of them must still decide. Whichever finishes last sets the list.
 */
export async function followCurrentAnswer(written: WaitingChange): Promise<void> {
  const { change, soreSpot } = written;
  const current =
    (await currentAnswersOfChange(changeKeyOf(change.item.id))).find(
      (row) => row.soreSpotId === soreSpot.id,
    ) ?? written.answer;
  const wanted = current.kind === 'waiting' ? current.followUpId : undefined;
  const waiting = (await listWaitingOf(change.item.id)).filter(
    (entry) => entry.soreSpotId === soreSpot.id,
  );
  const now = { ...written, answer: current };
  for (const entry of waiting)
    if (entry.followUpId !== wanted) await leaveWaitingList(now, entry.followUpId);
  // A new "waiting" answer joins again under its own words, as it always did.
  const joined = waiting.some((entry) => entry.followUpId === wanted && entry.ref === current.id);
  if (wanted && !joined) await joinWaitingList(now, wanted);
}
