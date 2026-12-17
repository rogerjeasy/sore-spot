/**
 * The check's answers: which one stands for a sore spot, and when one is asked again. An answer
 * belongs to the footprint entries its card showed, not to the work item: a push that reaches
 * more of the sore code is asked again. An answer given while a pull request's check waited
 * also belongs to that pull request: another pull request of the same work item is asked again.
 * A new commit of the same pull request is not.
 */
import type { CheckOutcome } from '../../shared/domain';
import type { AnswerView } from '../../shared/views/card';
import { currentAnswersOfChange, currentAnswersOfChangeFor } from '../store/ledger/answers';
import { notePullRequest } from '../store/support/pullRequests';
import { toAnswerViews } from './answerViews';
import type { CardRequest } from './cards';
import { changeKeyOf } from './changes';
import type { NamedWorkItem } from './workItems';

/** The change's current answer for a sore spot, with the places it was given for. */
export interface GivenAnswer {
  view: AnswerView;
  /** Absent on an answer from before places were kept. */
  places?: readonly string[];
  /** The pull request it was given for, "owner/name#12"; absent when it stands for any. */
  pullRequest?: string;
}

/**
 * The current answer this change has given, per sore spot. A pull request's check takes the
 * answer given for it, where there is one, before the change's latest.
 */
export async function answersOf(
  change: NamedWorkItem | undefined,
  pullRequest: string | undefined,
): Promise<Map<string, GivenAnswer>> {
  if (!change) return new Map();
  const key = changeKeyOf(change.item.id);
  const [latest, own] = await Promise.all([
    currentAnswersOfChange(key),
    pullRequest ? currentAnswersOfChangeFor(key, pullRequest) : [],
  ]);
  const chosen = new Map([...latest, ...own].map((row) => [row.soreSpotId, row]));
  const rows = [...chosen.values()];
  const views = await toAnswerViews(rows);
  return new Map(
    rows.flatMap((row) => {
      const view = views.get(row.id);
      return view
        ? [[row.soreSpotId, { view, places: row.places, pullRequest: row.pullRequest }] as const]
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
 * names none, as an older Action's, and an answer given with none waiting, stand for any.
 */
const forOtherPullRequest = (given: GivenAnswer, pullRequest: string | undefined): boolean =>
  given.pullRequest !== undefined && pullRequest !== undefined && given.pullRequest !== pullRequest;

type AskedAgain = Pick<CardRequest, 'answerOutgrown' | 'answerOtherPullRequest'>;

/** The answer that stands for a card, and why it is asked again when none does. */
export function standing(
  given: GivenAnswer | undefined,
  now: { planningOnly: boolean; matched: readonly string[]; pullRequest?: string },
): { answer?: AnswerView; askedAgain: AskedAgain } {
  // A note at the planning moment asks nothing, so there is nothing to ask again.
  if (given === undefined || now.planningOnly) return { answer: given?.view, askedAgain: {} };
  if (forOtherPullRequest(given, now.pullRequest))
    return { askedAgain: { answerOtherPullRequest: true } };
  if (!answerCovers(given, now.matched)) return { askedAgain: { answerOutgrown: true } };
  return { answer: given.view, askedAgain: {} };
}

/** The outcomes a pull request's check passes on. */
const PASSING: ReadonlySet<CheckOutcome> = new Set(['nothing', 'note', 'cure']);

/**
 * A pull request's check that waits for an answer is noted for its work item, so an answer
 * given in Jira meanwhile is bound to it; one that passes stops being the one.
 */
export async function noteCheck(
  change: NamedWorkItem | undefined,
  pullRequest: string | undefined,
  outcome: CheckOutcome,
): Promise<void> {
  if (change && pullRequest)
    await notePullRequest(change.item.id, pullRequest, !PASSING.has(outcome));
}
