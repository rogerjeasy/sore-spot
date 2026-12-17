/**
 * Which pull request an answer given in Jira, or a confirmation, is bound to. Exactly one
 * waiting: that one. Several: the one the person chose on the card, and only if it is among
 * them, read here on the server. None: it stands for any, as before. When the waiting pull
 * requests cannot be read, nothing is recorded: it is refused, to be tried again.
 */
import { PULL_REQUEST_CHOICE } from '../../shared/answerWords';
import type { Surface } from '../../shared/domain';
import type { AnswerRow } from '../store/rows';
import type { WaitingPullRequest } from '../store/support/pullRequests';
import { waitingNotes } from '../store/support/pullRequests';
import { choiceTokenOf, tokenOf } from './seenTokens';
import { UserError } from './workItems';

/**
 * The pull requests that wait on the work item, each with the head commit it was last checked
 * at. Refused, in plain words, when unreadable.
 */
export async function waitingOn(workItemId: string): Promise<WaitingPullRequest[]> {
  try {
    return await waitingNotes(workItemId);
  } catch (error) {
    console.error('waiting pull requests not read', error instanceof Error ? error.message : error);
    throw new UserError(PULL_REQUEST_CHOICE.unread);
  }
}

/** The tokens of the head commits a screen showed (seenTokens.ts). Absent: no screen. */
export type SeenHeads = readonly string[];

/**
 * A screen stands behind the head commit it showed. A pull request that has moved on since, or
 * one whose head the screen did not send, is refused: nobody saw what would be recorded.
 */
export async function requireSeen(
  waiting: WaitingPullRequest,
  seen: SeenHeads | undefined,
): Promise<void> {
  if (seen === undefined || !waiting.headSha) return;
  if (!seen.includes(await tokenOf(waiting.pullRequest, waiting.headSha)))
    throw new UserError(PULL_REQUEST_CHOICE.newCommits);
}

/**
 * The waiting pull request a choice names: a screen sends a choice token (seenTokens.ts), an
 * agent's tool the name itself. Undefined when it names none of them.
 */
async function chosenAmong(
  waiting: readonly WaitingPullRequest[],
  chosen: string,
): Promise<WaitingPullRequest | undefined> {
  for (const each of waiting)
    if (each.pullRequest === chosen || (await choiceTokenOf(each.pullRequest)) === chosen)
      return each;
  return undefined;
}

/** The waiting pull request to bind to, of those read, or none. */
async function chooseAmong(
  waiting: readonly WaitingPullRequest[],
  chosen: string | undefined,
): Promise<WaitingPullRequest | undefined> {
  if (chosen !== undefined) {
    const found = await chosenAmong(waiting, chosen);
    if (!found) throw new UserError(PULL_REQUEST_CHOICE.gone);
    return found;
  }
  if (waiting.length > 1) throw new UserError(PULL_REQUEST_CHOICE.choose);
  return waiting[0];
}

/**
 * The pull request to bind to, with the head commit it waits at, or none. `chosen` is what a
 * screen sent: never trusted, only looked up among those that wait.
 */
export async function bindingOf(
  workItemId: string,
  chosen: string | undefined,
  seen: SeenHeads | undefined,
): Promise<WaitingPullRequest | undefined> {
  const bound = await chooseAmong(await waitingOn(workItemId), chosen);
  if (bound) await requireSeen(bound, seen);
  return bound;
}

/** Refuses a choice of another pull request than one an answer was already given for. */
async function refuseElsewhere(
  waiting: readonly WaitingPullRequest[],
  answers: ReadonlyArray<Pick<AnswerRow, 'pullRequest'>>,
  chosen: string | undefined,
): Promise<void> {
  if (chosen === undefined) return;
  const choice = (await chosenAmong(waiting, chosen))?.pullRequest ?? chosen;
  if (answers.some((answer) => answer.pullRequest && answer.pullRequest !== choice))
    throw new UserError(PULL_REQUEST_CHOICE.boundElsewhere);
}

/**
 * What a confirmation binds: the answers given with no pull request, to the one bound as for
 * an answer. An answer already given for a pull request keeps it: it is never re-bound, and a
 * choice of another is refused before anything is recorded. Each confirmation keeps the head
 * commit its pull request waits at, when it waits, and only if the screen showed that one: on
 * an agent's pull request a new commit after it asks again.
 */
export async function confirmationBinding(
  workItemId: string,
  answers: ReadonlyArray<Pick<AnswerRow, 'id' | 'pullRequest'>>,
  chosen: string | undefined,
  seen: SeenHeads,
): Promise<{ pullRequest?: string; unbound: string[]; heads: Map<string, string> }> {
  const waiting = await waitingOn(workItemId);
  await refuseElsewhere(waiting, answers, chosen);
  const unbound = answers.filter((answer) => !answer.pullRequest).map((answer) => answer.id);
  const bound = unbound.length > 0 ? await chooseAmong(waiting, chosen) : undefined;
  const byName = new Map(waiting.map((each) => [each.pullRequest, each]));
  const heads = new Map<string, string>();
  for (const answer of answers) {
    const waits = byName.get(answer.pullRequest ?? bound?.pullRequest ?? '');
    if (!waits) continue;
    await requireSeen(waits, seen);
    if (waits.headSha) heads.set(answer.id, waits.headSha);
  }
  return { ...(bound ? { pullRequest: bound.pullRequest } : {}), unbound, heads };
}

/**
 * For a screen: the pull requests to choose among, when several wait, and the head commit each
 * waits at, which the screen sends back with an answer or a confirmation. Unreadable: none.
 */
export async function choicesOn(workItemId: string): Promise<ScreenWaiting> {
  try {
    const waiting = await waitingNotes(workItemId);
    const names = waiting.map((each) => each.pullRequest).sort();
    const choices = await Promise.all(
      names.map(async (pullRequest) => ({ value: await choiceTokenOf(pullRequest), pullRequest })),
    );
    const withHead = waiting.flatMap((each) =>
      each.headSha ? [{ pullRequest: each.pullRequest, headSha: each.headSha }] : [],
    );
    const heads = Object.fromEntries(withHead.map((each) => [each.pullRequest, each.headSha]));
    const tokens = await Promise.all(
      withHead.map((each) => tokenOf(each.pullRequest, each.headSha)),
    );
    return {
      ...(names.length > 1 ? { choices } : {}),
      ...(tokens.length ? { heads, tokens } : {}),
    };
  } catch {
    // The answer itself reads them again, and is refused if they still cannot be read.
    return {};
  }
}

/** What a screen is told of the waiting pull requests: choices, heads, and their tokens. */
export interface ScreenWaiting {
  choices?: Array<{ value: string; pullRequest: string }>;
  heads?: Record<string, string>;
  tokens?: string[];
}

/**
 * What only a screen is told: the pull requests to choose among, the heads they wait at, and the
 * tokens it sends back. A viewer shown only restricted cards gets no pull request's name: its
 * choices are numbered, and it gets no heads, only their tokens. With a card in full too, a
 * restricted card still shows numbers (the screen labels it so, CardChoices.ts).
 */
export const screenFields = (waiting: ScreenWaiting, restrictedOnly: boolean) => ({
  ...(waiting.choices
    ? {
        pullRequestChoices: waiting.choices.map((each, index) => ({
          value: each.value,
          label: restrictedOnly ? PULL_REQUEST_CHOICE.numbered(index) : each.pullRequest,
        })),
      }
    : {}),
  ...(waiting.heads && !restrictedOnly ? { waitingHeads: waiting.heads } : {}),
  ...(waiting.tokens ? { waitingTokens: waiting.tokens } : {}),
});

/**
 * A screen showing cards names the pull requests to choose among, when several wait, and the
 * head commit each waits at. Nothing for a pull request's check or an agent's.
 */
export const screenWaitingFor = (
  workItemId: string | undefined,
  surface: Surface,
  cards: number,
): Promise<ScreenWaiting> =>
  workItemId && cards > 0 && (surface === 'panel' || surface === 'check_screen')
    ? choicesOn(workItemId)
    : Promise.resolve({});
