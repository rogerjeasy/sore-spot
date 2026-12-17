/**
 * One confirmation per work item. A comment-only change that touches two sore spots needed two
 * confirmations; now a person stands behind every agent answer on the work item at once, under
 * the same rules as one answer, and each answer is still recorded as confirmed by them.
 */
import { isAnswerAcceptable } from '../../core/threshold';
import { CONFIRM_ALL, CONFIRM_WHO } from '../../shared/verdictWords';
import { canEdit } from '../jira/viewerReader';
import type { Requester } from '../requester';
import {
  bindToPullRequest,
  confirmationsOf,
  findAnswer,
  currentAnswersOfChange,
  recordConfirmation,
} from '../store/ledger/answers';
import type { AnswerRow } from '../store/rows';
import { changeKeyOf } from './changes';
import type { SeenHeads } from './pullRequestBinding';
import { confirmationBinding, requireSeen, waitingOn } from './pullRequestBinding';
import { UserError } from './workItems';

/** The head commit a confirmation is given at, when its pull request waits at one. */
const headOf = (heads: ReadonlyMap<string, string>, answerId: string): { headSha?: string } => {
  const headSha = heads.get(answerId);
  return headSha ? { headSha } : {};
};

/** At most this many answers in one confirmation: a panel shows three cards. */
const MAX_AT_ONCE = 20;

export interface ConfirmedAll {
  confirmed: number;
  /** Answers the person may not confirm: on a site's own records, their own agent's. */
  leftForSomeoneElse: number;
}

/**
 * The chosen answers that still wait for a person: an agent's needing it, or the answer of a
 * person whose own agent answered on the work item (services/answers.ts), not yet confirmed.
 */
async function stillWaiting(answers: readonly AnswerRow[]): Promise<AnswerRow[]> {
  const confirmed = new Set(
    (await confirmationsOf(answers.map((answer) => answer.id))).map((row) => row.answerId),
  );
  return answers.filter(
    (answer) =>
      !isAnswerAcceptable({
        actorKind: answer.actorKind,
        neededConfirmation: answer.neededConfirmation,
        confirmed: confirmed.has(answer.id),
      }),
  );
}

/**
 * Confirms, at once, the agent answers the panel showed on this work item. Each must still be
 * the work item's current answer for its sore spot. The rules are those of one answer: the
 * right to edit the work item, and on a site's own records never the person the agent works
 * for, nor a person their own answer that needs another (both are left for someone else;
 * sample data lets one person try it alone).
 */
export async function confirmAnswersOnWorkItem(
  workItemId: string,
  answerIds: readonly string[],
  by: Requester,
  screen: { forPullRequest?: string; seen?: SeenHeads } = {},
): Promise<ConfirmedAll> {
  const { forPullRequest, seen = [] } = screen;
  const ids = [...new Set(answerIds)].slice(0, MAX_AT_ONCE);
  if (ids.length === 0) throw new UserError(CONFIRM_ALL.none);
  const current = await currentAnswersOfChange(changeKeyOf(workItemId));
  const chosen = current.filter((answer) => ids.includes(answer.id));
  if (chosen.length !== ids.length) throw new UserError(CONFIRM_ALL.changed);
  const waiting = await stillWaiting(chosen);
  if (waiting.length === 0) throw new UserError(CONFIRM_ALL.none);
  const allowed = waiting.filter((answer) => !isOwnAnswerOnRealRecords(answer, by));
  const first = waiting[0];
  if (allowed.length === 0 && first)
    throw new UserError(CONFIRM_WHO.notTheirs(first.actorKind, first.byName));
  if (!(await canEdit(workItemId))) throw new UserError(CONFIRM_ALL.noRight);
  // Confirmed while a pull request's check waits: those not yet bound stand for it from now
  // on; one already bound keeps its own. Read first, so none is left unbound or re-bound.
  const { pullRequest, unbound, heads } = await confirmationBinding(
    workItemId,
    allowed,
    forPullRequest,
    seen,
  );
  for (const answer of allowed)
    await recordConfirmation({
      answerId: answer.id,
      byAccountId: by.accountId,
      byName: by.name,
      ...headOf(heads, answer.id),
    });
  if (pullRequest) await bindToPullRequest(unbound, pullRequest);
  return { confirmed: allowed.length, leftForSomeoneElse: waiting.length - allowed.length };
}

/**
 * A person stands behind an agent's answer. A confirmation exists only on a screen, where
 * the actor is a person by construction, and needs the right to edit the change's work item.
 */
/**
 * True when this person may not confirm this answer: on a site's own records, the person an
 * agent works for cannot stand behind its answer alone. On sample data they may, so one
 * person can try the whole loop.
 */
export const isOwnAnswerOnRealRecords = (
  answer: Pick<AnswerRow, 'world' | 'byAccountId'>,
  by: Requester,
): boolean =>
  answer.world !== 'sample' && Boolean(answer.byAccountId) && answer.byAccountId === by.accountId;

/** The answer, if this person may confirm it: never their own agent's on a site's records. */
async function mayConfirm(
  answerId: string,
  by: Requester,
): Promise<AnswerRow & { workItemId: string }> {
  const answer = await findAnswer(answerId);
  if (!answer?.workItemId) throw new UserError('This answer no longer exists.');
  if (isOwnAnswerOnRealRecords(answer, by))
    throw new UserError(CONFIRM_WHO.notTheirs(answer.actorKind, answer.byName));
  if (!(await canEdit(answer.workItemId))) {
    throw new UserError('Confirming an answer needs the right to edit its work item.');
  }
  return { ...answer, workItemId: answer.workItemId };
}

/**
 * An answer a person confirmed at an older head of its pull request, confirmed again at the head
 * it waits at now, which the screen showed: a new confirmation, under the same rights as the
 * first. Refused for an answer never confirmed, or already confirmed at this head.
 */
export async function confirmAgain(
  answerId: string,
  by: Requester,
  seen: SeenHeads,
): Promise<void> {
  const answer = await mayConfirm(answerId, by);
  const confirmations = await confirmationsOf([answerId]);
  const latest = confirmations[confirmations.length - 1];
  const waits = answer.pullRequest
    ? (await waitingOn(answer.workItemId)).find((each) => each.pullRequest === answer.pullRequest)
    : undefined;
  if (!latest || !waits?.headSha || latest.headSha === waits.headSha)
    throw new UserError(CONFIRM_AGAIN_NOTHING);
  await requireSeen(waits, seen);
  await recordConfirmation({
    answerId,
    byAccountId: by.accountId,
    byName: by.name,
    headSha: waits.headSha,
  });
}

/** A first confirmation of an answer that has one: refused, never recorded twice. */
const ALREADY_CONFIRMED =
  'This answer is already confirmed. Reload the work item: if its pull request has new commits, confirm it again there.';

/** Nothing to confirm again: never confirmed, or its pull request is at the confirmed head. */
const CONFIRM_AGAIN_NOTHING =
  'This answer has nothing new to confirm. Reload the work item and look again.';

export async function confirmAnswer(
  answerId: string,
  by: Requester,
  forPullRequest?: string,
  seen: SeenHeads = [],
): Promise<void> {
  const answer = await mayConfirm(answerId, by);
  // Confirmed once already: only confirming again, at a new head, adds another.
  if ((await confirmationsOf([answerId])).length > 0) throw new UserError(ALREADY_CONFIRMED);
  // Confirmed while a pull request's check waits: it stands for that pull request from now on,
  // unless it was given for one already. Read first, so it is never left unbound or re-bound.
  const { pullRequest, heads } = await confirmationBinding(
    answer.workItemId,
    [answer],
    forPullRequest,
    seen,
  );
  await recordConfirmation({
    answerId,
    byAccountId: by.accountId,
    byName: by.name,
    ...headOf(heads, answerId),
  });
  if (pullRequest) await bindToPullRequest([answerId], pullRequest);
}
