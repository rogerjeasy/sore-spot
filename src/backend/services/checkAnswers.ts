/**
 * The check's answers: which one stands for a sore spot, and when one is asked again. An answer
 * belongs to the footprint entries its card showed, not to the work item: a push that reaches
 * more of the sore code is asked again. An answer also belongs to one pull request: the one that
 * waited when it was given, or the one a person confirmed it for. Given while none waited, it
 * stands only for checks of no pull request (the panel, an agent's preview); a pull request's
 * check asks for its own. Another pull request of the same work item is asked again, whatever
 * its title names. An answer that came from an agent or needed a person's confirmation belongs
 * to the head commit it was confirmed at, and so does any answer on an agent's pull request or
 * one whose maker cannot be told: a new commit asks again, so a person confirms again. A
 * person's own answer on a person's pull request is not bound to a head.
 */
import { PULL_REQUEST_CHOICE } from '../../shared/answerWords';
import type { CheckOutcome } from '../../shared/domain';
import type { AnswerView } from '../../shared/views/card';
import {
  confirmationsOf,
  currentAnswersApplyingTo,
  currentAnswersOfChange,
  currentUnboundAnswers,
} from '../store/ledger/answers';
import type { AnswerRow, ConfirmationRow } from '../store/rows';
import { notePassingBatch, notePullRequest } from '../store/support/pullRequests';
import { toAnswerViews } from './answerViews';
import type { CardRequest } from './cards';
import type { CheckInput } from './check';
import { changeKeyOf } from './changes';
import type { NamedWorkItem } from './workItems';
import { UserError } from './workItems';

/** The change's current answer for a sore spot, with the places it was given for. */
export interface GivenAnswer {
  view: AnswerView;
  /** Absent on an answer from before places were kept. */
  places?: readonly string[];
  /** The pull request it was given for, "owner/name#12"; absent when none is yet. */
  pullRequest?: string;
  /** The head commit a person stood behind (confirmedHead); absent when none is known. */
  headSha?: string;
  /** A person confirmed it, at the head its newest confirmation names, if any. */
  confirmed?: { headSha?: string };
  /** It came from an agent or needed a person's confirmation: bound to its head on any pull request. */
  headBound?: boolean;
}

/** The pull request a check is of. */
export interface CheckedAt {
  pullRequest?: string;
}

/**
 * Per sore spot, the answer that speaks for this check. For a pull request: the newest given for
 * it, unless an answer given while no pull request waited is newer. That one never grants the
 * pull request a pass, but it takes back the older one: it is chosen, and asks again
 * (forNoPullRequest). An answer for another pull request never touches this one's.
 */
async function rowsOf(changeKey: string, pullRequest: string | undefined): Promise<AnswerRow[]> {
  const [latest, applying, unbound] = await Promise.all([
    currentAnswersOfChange(changeKey),
    pullRequest ? currentAnswersApplyingTo(changeKey, pullRequest) : [],
    pullRequest ? currentUnboundAnswers(changeKey) : [],
  ]);
  const chosen = new Map(latest.map((row) => [row.soreSpotId, row]));
  const newestUnbound = new Map(unbound.map((row) => [row.soreSpotId, row]));
  for (const own of applying) {
    const newer = newestUnbound.get(own.soreSpotId);
    chosen.set(own.soreSpotId, newer && newer.at > own.at ? newer : own);
  }
  return [...chosen.values()];
}

/**
 * The head commit a person stood behind: the confirmation's, when the answer was confirmed or
 * needs it; else the head the person's own answer was given at. Never one a check filled in: a
 * confirmation with no head is no head at all, and asks again on an agent's pull request.
 */
function confirmedHead(row: AnswerRow, confirmations: Map<string, ConfirmationRow>) {
  const confirmation = confirmations.get(row.id);
  if (confirmation) return confirmation.headSha;
  return row.actorKind === 'agent' || row.neededConfirmation ? undefined : row.headSha;
}

/**
 * The current answer this change has given, per sore spot. A pull request's check takes the
 * newest answer given for it. One given for another pull request, or with none waiting, never
 * stands for it; it is kept only to say why the card asks again. A check binds nothing: only an
 * answer or a confirmation given while the pull request waits does.
 */
export async function answersOf(
  change: NamedWorkItem | undefined,
  at: CheckedAt = {},
): Promise<Map<string, GivenAnswer>> {
  if (!change) return new Map();
  const rows = await rowsOf(changeKeyOf(change.item.id), at.pullRequest);
  const [views, confirmations] = await Promise.all([
    toAnswerViews(rows),
    confirmationsOf(rows.map((row) => row.id)),
  ]);
  const confirmedAt = new Map(confirmations.map((row) => [row.answerId, row]));
  return new Map(
    rows.flatMap((row) => {
      const view = views.get(row.id);
      const headSha = confirmedHead(row, confirmedAt);
      const confirmation = confirmedAt.get(row.id);
      return view
        ? [
            [
              row.soreSpotId,
              {
                view,
                places: row.places,
                pullRequest: row.pullRequest,
                ...(headSha ? { headSha } : {}),
                ...(confirmation ? { confirmed: { headSha: confirmation.headSha } } : {}),
                ...(row.actorKind === 'agent' || row.neededConfirmation ? { headBound: true } : {}),
              },
            ] as const,
          ]
        : [];
    }),
  );
}

/** An answer stands while every entry the card matches now was among those it was given for. */
export function answerCovers(given: GivenAnswer, matched: readonly string[]): boolean {
  const places = new Set(given.places ?? []);
  return matched.every((entryId) => places.has(entryId));
}

/**
 * The answer was given for another pull request than the one being checked. A check that
 * names none, as an older Action's or the panel's, is not asked again for it.
 */
const forOtherPullRequest = (given: GivenAnswer, pullRequest: string | undefined): boolean =>
  given.pullRequest !== undefined && pullRequest !== undefined && given.pullRequest !== pullRequest;

/**
 * Given while no pull request waited, checked now for one: it does not stand for it. A pull
 * request's title is its author's to write, so naming the work item binds nothing.
 */
const forNoPullRequest = (given: GivenAnswer, pullRequest: string | undefined): boolean =>
  given.pullRequest === undefined && pullRequest !== undefined;

/**
 * New commits since it was confirmed: on a pull request an agent made or may have made, or for
 * an answer that came from an agent or needed a person's confirmation, whoever the check took
 * the pull request's maker for. A head that is not known, on either side, asks again too: it
 * fails closed. A check that names no pull request (the panel, an older Action) is not bound to
 * a head at all.
 */
const hasNewCommits = (given: GivenAnswer, now: Now): boolean =>
  (now.byAgent === true || given.headBound === true) &&
  now.pullRequest !== undefined &&
  (now.headSha === undefined || given.headSha !== now.headSha);

type AskedAgain = Pick<
  CardRequest,
  'answerOutgrown' | 'answerOtherPullRequest' | 'answerNoPullRequest' | 'answerNewCommits'
>;

interface Now {
  planningOnly: boolean;
  matched: readonly string[];
  pullRequest?: string;
  headSha?: string;
  /** An agent made the pull request, or its maker cannot be told. */
  byAgent?: boolean;
}

/** The answer that stands for a card, and why it is asked again when none does. */
export function standing(
  given: GivenAnswer | undefined,
  now: Now,
): { answer?: AnswerView; askedAgain: AskedAgain } {
  // A note at the planning moment asks nothing, so there is nothing to ask again.
  if (given === undefined || now.planningOnly) return { answer: given?.view, askedAgain: {} };
  if (forOtherPullRequest(given, now.pullRequest))
    return { askedAgain: { answerOtherPullRequest: true } };
  if (forNoPullRequest(given, now.pullRequest))
    return { askedAgain: { answerNoPullRequest: true } };
  if (hasNewCommits(given, now)) return { askedAgain: { answerNewCommits: true } };
  if (!answerCovers(given, now.matched)) return { askedAgain: { answerOutgrown: true } };
  return { answer: given.view, askedAgain: {} };
}

/**
 * On a screen: an answer a person confirmed at an older head of the pull request it is bound
 * to, which waits now at another, offers to be confirmed again at the current head.
 */
export function offerConfirmAgain(
  requests: readonly CardRequest[],
  answers: ReadonlyMap<string, GivenAnswer>,
  heads: Readonly<Record<string, string>> | undefined,
): CardRequest[] {
  return requests.map((request) => {
    const given = answers.get(request.soreSpot.id);
    const now = given?.pullRequest ? heads?.[given.pullRequest] : undefined;
    if (!request.answer || !given?.confirmed || !now || given.confirmed.headSha === now)
      return request;
    // A restricted card never names a head commit of its pull request.
    if (request.form === 'restricted') return request;
    return { ...request, answer: { ...request.answer, confirmAgainAt: now } };
  });
}

/** The outcomes a pull request's check passes on. */
const PASSING: ReadonlySet<CheckOutcome> = new Set(['nothing', 'note', 'cure']);

/**
 * A pull request's check that waits for an answer is noted for its work item, so an answer
 * given in Jira meanwhile is bound to it. A check sent whole that passes takes it out. Of one
 * sent in batches, the final batch of a head commit takes it out once every batch of that head
 * passed; a batch that names neither its place nor the head commit leaves the note to its time
 * to live. A note that cannot be kept fails the check, as a refusal, so the Action fails it
 * even with fail-open: an answer would otherwise bind to nothing and stand for every pull
 * request of the work item.
 */
export async function noteCheck(
  change: NamedWorkItem | undefined,
  input: Pick<CheckInput, 'pullRequest' | 'wholeChange' | 'headSha' | 'batch'>,
  outcome: CheckOutcome,
): Promise<void> {
  if (!change || !input.pullRequest) return;
  const waiting = !PASSING.has(outcome);
  try {
    if (waiting || input.wholeChange)
      await notePullRequest(change.item.id, input.pullRequest, waiting, input.headSha);
    else if (input.batch && input.headSha)
      await notePassingBatch(change.item.id, input.pullRequest, input.headSha, input.batch);
  } catch (error) {
    console.error('pull request note not kept', error instanceof Error ? error.message : error);
    throw new UserError(PULL_REQUEST_CHOICE.notKept);
  }
}
