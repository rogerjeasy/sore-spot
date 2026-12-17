/**
 * The answer service: records an answer, a confirmation, and a place on the waiting list
 * (architecture, section 9.2). An answer given through a tool is recorded as "by an agent,
 * for" the person; one given on a screen is recorded as by the person. Nothing in the
 * request can change which of these it is.
 */
import { severityLevel } from '../../core/severity';
import { agentLineAt, isAnswerAsked } from '../../core/threshold';
import type { Actor, AnswerKind, Surface } from '../../shared/domain';
import { ANSWER_KINDS, DAY_MS } from '../../shared/domain';
import { ANSWER_STALE, FOLLOW_UP_FIX_LINE } from '../../shared/answerWords';
import type { EffectiveSettings } from '../../shared/settings';
import type { As } from '../jira/client';
import { enqueue } from '../jobs/queue';
import { actorHash } from '../requester';
import type { Requester } from '../requester';
import { findSoreSpot } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { agentAnsweredFor, recordAnswer } from '../store/ledger/answers';
import { placesTouched, recordTouch } from '../store/ledger/touches';
import type { AnswerRow, SoreSpotWithState } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { followCurrentAnswer } from './answerWaiting';
import { confirmHandsOffAnswer } from './handsOffClearance';
import { findTouched } from './checkMatch';
import { changeKeyOf } from './changes';
import { bindingOf } from './pullRequestBinding';
import { isUnfinished, loadFollowUps } from './followUps';
import type { NamedWorkItem } from './workItems';
import { nameWorkItem, UserError } from './workItems';

const MAX_LINE = 500;

export interface AnswerInput {
  soreSpotId: string;
  workItemKey: string;
  kind: AnswerKind;
  /** One line, in the answerer's own words. */
  line: string;
  /** For "waiting": the follow-up the work waits for. Defaults to the oldest unfinished one. */
  followUpId?: string;
  actor: Actor;
  by: Requester;
  surface: Surface;
  readers: readonly As[];
  /**
   * The footprint entries the card being answered showed it matched (CardView.covers). Only
   * these are stored with the answer. Every surface with a card sends them; an agent's tool,
   * which has none, answers for what its own checks of the change recorded.
   */
  covers?: readonly string[];
  /** A pull request's files, as its code host lists them: the card must show all they match. */
  changePlaces?: { repository?: string; paths: readonly string[] };
  /** The pull request it is given on, "owner/name#12"; else the one whose check waits, if any. */
  pullRequest?: string;
  /** The head commit of the pull request it is given on, when the bridge says so. */
  headSha?: string;
  /** The tokens of the head commits the screen showed (AnswerInput); absent from a tool. */
  seen?: readonly string[];
  /**
   * A screen's choice, when several pull requests wait: only taken if it is one of them.
   * Never the same as `pullRequest`, which only the bridge sets.
   */
  forPullRequest?: string;
}

function validate(input: AnswerInput): string {
  // The quick answer of a follow-up's own change needs no words of its own.
  const line = input.line.trim() || (input.kind === 'follow_up_fix' ? FOLLOW_UP_FIX_LINE : '');
  if (!ANSWER_KINDS.includes(input.kind))
    throw new UserError('The answer must be one of the kinds a card offers.');
  if (line.length === 0) throw new UserError('An answer needs one line saying why.');
  if (line.length > MAX_LINE)
    throw new UserError(`An answer is one line, at most ${MAX_LINE} characters.`);
  // An agent that works for nobody cannot answer: every answer carries a name.
  if (!input.actor.accountId) throw new UserError('An answer needs a person behind it.');
  return line;
}

async function openSoreSpot(soreSpotId: string): Promise<SoreSpotWithState> {
  const soreSpot = await findSoreSpot(soreSpotId);
  if (!soreSpot) throw new UserError('This sore spot no longer exists.');
  if (soreSpot.state !== 'open') throw new UserError('Only an open sore spot takes an answer.');
  return soreSpot;
}

/** At "hands off", an agent's answer is refused: only a person's own answer counts. */
function refuseHandsOff(soreSpot: SoreSpotWithState, actor: Actor, settings: EffectiveSettings) {
  if (actor.kind !== 'agent') return;
  const level = severityLevel(soreSpot, settings.priorityOrder);
  if (isAnswerAsked(level, settings) && agentLineAt(level, settings) === 'hands_off')
    throw new UserError(
      `Hands off: an agent may not change code on the sore spot of ${soreSpot.incidentKey} until its follow-up ships. Give the work to a person; only their own answer counts.`,
    );
}

/** How long an agent's answer on a sore spot binds the person it works for, on any work item. */
export const OWN_AGENT_DAYS = 30;

/**
 * At "confirm", an agent's answer waits for a named person. So does the answer of the person
 * it works for, on a work item where their agent answered, or on any work item when their agent
 * answered this sore spot in the last OWN_AGENT_DAYS days: otherwise they could give the same
 * answer themselves, here or under another work item, and step around the confirmation. On
 * sample data a person's answer stands, so one person can try the loop alone. Anywhere else a
 * person's own answer stands at once.
 */
async function needsConfirmation(
  soreSpot: SoreSpotWithState,
  actor: Actor,
  changeKey: string,
  settings: EffectiveSettings,
): Promise<boolean> {
  const level = severityLevel(soreSpot, settings.priorityOrder);
  if (!isAnswerAsked(level, settings) || agentLineAt(level, settings) !== 'confirm') return false;
  if (actor.kind === 'agent') return true;
  if (soreSpot.world === 'sample' || !actor.accountId) return false;
  const since = new Date(Date.now() - OWN_AGENT_DAYS * DAY_MS).toISOString();
  return agentAnsweredFor({
    changeKey,
    soreSpotId: soreSpot.id,
    accountId: actor.accountId,
    since,
  });
}

/**
 * "The follow-up's fix" is the answer of a sore spot's own approved follow-up, and of no other
 * work item: anywhere else it would be a way around the three answers.
 */
async function requireOwnFollowUp(input: AnswerInput, change: NamedWorkItem): Promise<void> {
  if (input.kind !== 'follow_up_fix') return;
  const roles = await listRolesOfWorkItems([change.item.id]);
  const own = roles.some(
    (role) =>
      role.soreSpotId === input.soreSpotId &&
      role.role === 'follow_up' &&
      role.status === 'approved',
  );
  if (!own)
    throw new UserError(
      `${change.item.itemKey} is not an approved follow-up of this sore spot, so it cannot answer that it is the follow-up's fix.`,
    );
}

async function chooseFollowUp(
  input: AnswerInput,
  soreSpot: SoreSpotWithState,
  settings: EffectiveSettings,
) {
  const unfinished = (await loadFollowUps([soreSpot], settings)).filter(isUnfinished);
  const chosen = input.followUpId
    ? unfinished.find((followUp) => followUp.item.id === input.followUpId)
    : [...unfinished].sort((a, b) => a.item.createdAt.localeCompare(b.item.createdAt))[0];
  if (!chosen) throw new UserError('This sore spot has no unfinished follow-up to wait for.');
  return chosen;
}

async function ensureTouch(
  input: AnswerInput,
  change: NamedWorkItem,
  soreSpot: SoreSpotWithState,
): Promise<void> {
  await recordTouch({
    soreSpotId: soreSpot.id,
    changeKey: changeKeyOf(change.item.id),
    workItemId: change.item.id,
    workItemKey: change.item.itemKey,
    workItemTitle: change.item.title,
    actorKind: input.actor.kind,
    actorHash: await actorHash(input.actor),
    surface: input.surface,
    place: '',
    world: soreSpot.world,
  });
}

const sortedSet = (ids: readonly string[]): string[] => [...new Set(ids)].sort();

/**
 * What the answer is given for: the entries its card showed, and nothing it did not. Each must
 * be one a check of this change matched; a pull request's files may not reach one the card did
 * not show. Without a card (an agent's tool), what its checks recorded. Otherwise refused.
 */
async function answeredFor(
  input: AnswerInput,
  soreSpot: SoreSpotWithState,
  change: NamedWorkItem,
  settings: EffectiveSettings,
): Promise<string[]> {
  const recorded = new Set(await placesTouched(soreSpot.id, changeKeyOf(change.item.id)));
  // A screen's payload is the caller's to write: only a list of ids is read.
  const covers = Array.isArray(input.covers)
    ? input.covers.filter((id): id is string => typeof id === 'string')
    : undefined;
  if (!covers) {
    if (input.surface === 'tool') return sortedSet([...recorded]);
    throw new UserError(ANSWER_STALE);
  }
  const shown = sortedSet(covers);
  if (!shown.every((id) => recorded.has(id))) throw new UserError(ANSWER_STALE);
  if (input.changePlaces) {
    const touched = await findTouched(input.changePlaces, change, settings);
    const now = touched.found.find((found) => found.soreSpot.id === soreSpot.id)?.entries ?? [];
    if (!now.every((entry) => shown.includes(entry.id))) throw new UserError(ANSWER_STALE);
  }
  return shown;
}

/** The recorded answer, with whom to ask and what it waits for, so a reply can say both. */
export interface GivenAnswer extends AnswerRow {
  team: string;
  waitingForKey?: string;
}

/**
 * The pull request an answer stands for, with its head commit: the one it is given on, else the
 * one whose check is waiting on the work item, or of several the one chosen. None waiting: it
 * is bound to none, and stands only for checks of no pull request (checkAnswers.ts).
 */
async function boundTo(
  input: AnswerInput,
  change: NamedWorkItem,
): Promise<{ pullRequest?: string; headSha?: string }> {
  const bound = input.pullRequest
    ? { pullRequest: input.pullRequest, headSha: input.headSha }
    : await bindingOf(change.item.id, input.forPullRequest, input.seen);
  if (!bound) return {};
  return { pullRequest: bound.pullRequest, ...(bound.headSha ? { headSha: bound.headSha } : {}) };
}

export async function giveAnswer(input: AnswerInput): Promise<GivenAnswer> {
  const line = validate(input);
  const settings = await readSettings();
  const [soreSpot, change] = await Promise.all([
    openSoreSpot(input.soreSpotId),
    nameWorkItem(input.workItemKey, settings, input.readers),
  ]);
  refuseHandsOff(soreSpot, input.actor, settings);
  await requireOwnFollowUp(input, change);
  const followUp =
    input.kind === 'waiting' ? await chooseFollowUp(input, soreSpot, settings) : undefined;
  const changeKey = changeKeyOf(change.item.id);
  const neededConfirmation = await needsConfirmation(soreSpot, input.actor, changeKey, settings);
  const places = await answeredFor(input, soreSpot, change, settings);
  // Read before anything is written: an unreadable or unchosen pull request records nothing.
  const bound = await boundTo(input, change);
  await ensureTouch(input, change, soreSpot);
  const answer = await recordAnswer({
    soreSpotId: soreSpot.id,
    changeKey,
    workItemId: change.item.id,
    workItemKey: change.item.itemKey,
    kind: input.kind,
    line,
    byAccountId: input.by.accountId,
    byName: input.by.name,
    actorKind: input.actor.kind,
    neededConfirmation,
    followUpId: followUp?.item.id,
    surface: input.surface,
    world: soreSpot.world,
    places,
    ...bound,
  });
  await confirmHandsOffAnswer(answer, soreSpot, input.actor, settings);
  await followCurrentAnswer({ answer, change, soreSpot });
  await refreshCopies(soreSpot, change, settings);
  return { ...answer, team: soreSpot.team, waitingForKey: followUp?.item.itemKey };
}

/** The pressure fields and the panel's flag follow the ledger, through the queue. */
async function refreshCopies(
  soreSpot: SoreSpotWithState,
  change: NamedWorkItem,
  settings: EffectiveSettings,
) {
  const followUps = await loadFollowUps([soreSpot], settings);
  const followUpIds = [...new Set(followUps.map((followUp) => followUp.item.id))];
  await enqueue({ type: 'fields', followUpIds });
  await enqueue({ type: 'mark', issueIds: [change.item.id] });
}
