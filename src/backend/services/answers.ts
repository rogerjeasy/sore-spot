/**
 * The answer service: records an answer, a confirmation, and a place on the waiting list
 * (architecture, section 9.2). An answer given through a tool is recorded as "by an agent,
 * for" the person; one given on a screen is recorded as by the person. Nothing in the
 * request can change which of these it is.
 */
import { severityLevel } from '../../core/severity';
import { agentLineAt, isAnswerAsked } from '../../core/threshold';
import type { Actor, AnswerKind, Surface } from '../../shared/domain';
import { ANSWER_KINDS } from '../../shared/domain';
import { CONFIRM_WHO } from '../../shared/verdictWords';
import type { EffectiveSettings } from '../../shared/settings';
import type { As } from '../jira/client';
import { canEdit } from '../jira/viewerReader';
import { enqueue } from '../jobs/queue';
import { actorHash } from '../requester';
import type { Requester } from '../requester';
import { findSoreSpot } from '../store/catalogue/soreSpots';
import {
  agentAnsweredFor,
  currentAnswersOfChange,
  findAnswer,
  recordAnswer,
  recordConfirmation,
} from '../store/ledger/answers';
import { recordTouch } from '../store/ledger/touches';
import { recordWaitingEntry } from '../store/ledger/waiting';
import type { AnswerRow, SoreSpotWithState } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { requestChange } from '../writer/effects';
import { changeKeyOf } from './changes';
import type { FollowUp } from './followUps';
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
}

function validate(input: AnswerInput): string {
  const line = input.line.trim();
  if (!ANSWER_KINDS.includes(input.kind))
    throw new UserError('The answer must be one of the three kinds.');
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

/**
 * At "confirm", an agent's answer waits for a named person. So does the answer of the person
 * it works for, on a work item where their agent answered: otherwise they could give the same
 * answer themselves and step around the confirmation. On sample data a person's answer stands,
 * so one person can try the loop alone. Anywhere else a person's own answer stands at once.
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
  return agentAnsweredFor(changeKey, actor.accountId);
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

interface WaitingChange {
  answer: AnswerRow;
  change: NamedWorkItem;
  soreSpot: SoreSpotWithState;
}

/** The work item joins the follow-up's waiting list, and Jira's own link shows the wait. */
async function joinWaitingList(
  { answer, change, soreSpot }: WaitingChange,
  followUp: FollowUp,
): Promise<void> {
  const pair = { blockedId: change.item.id, blockerId: followUp.item.id };
  await recordWaitingEntry({
    workItemId: change.item.id,
    workItemKey: change.item.itemKey,
    workItemTitle: change.item.title,
    followUpId: followUp.item.id,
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
  previous: AnswerRow,
): Promise<void> {
  if (!previous.followUpId) return;
  const pair = { blockedId: change.item.id, blockerId: previous.followUpId };
  await recordWaitingEntry({
    workItemId: change.item.id,
    workItemKey: change.item.itemKey,
    workItemTitle: change.item.title,
    followUpId: previous.followUpId,
    soreSpotId: soreSpot.id,
    kind: 'released',
    ref: answer.id,
    world: soreSpot.world,
  });
  await requestChange({ kind: 'unlink_waiting', ...pair }, answer.id);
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

/** The recorded answer, with whom to ask and what it waits for, so a reply can say both. */
export interface GivenAnswer extends AnswerRow {
  team: string;
  waitingForKey?: string;
}

export async function giveAnswer(input: AnswerInput): Promise<GivenAnswer> {
  const line = validate(input);
  const settings = await readSettings();
  const [soreSpot, change] = await Promise.all([
    openSoreSpot(input.soreSpotId),
    nameWorkItem(input.workItemKey, settings, input.readers),
  ]);
  refuseHandsOff(soreSpot, input.actor, settings);
  const followUp =
    input.kind === 'waiting' ? await chooseFollowUp(input, soreSpot, settings) : undefined;
  const changeKey = changeKeyOf(change.item.id);
  const previous = (await currentAnswersOfChange(changeKey)).find(
    (row) => row.soreSpotId === soreSpot.id,
  );
  const neededConfirmation = await needsConfirmation(soreSpot, input.actor, changeKey, settings);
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
  });
  const waitingChange = { answer, change, soreSpot };
  if (previous?.kind === 'waiting' && previous.followUpId !== followUp?.item.id) {
    await leaveWaitingList(waitingChange, previous);
  }
  if (followUp) await joinWaitingList(waitingChange, followUp);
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

export async function confirmAnswer(answerId: string, by: Requester): Promise<void> {
  const answer = await findAnswer(answerId);
  if (!answer?.workItemId) throw new UserError('This answer no longer exists.');
  if (isOwnAnswerOnRealRecords(answer, by))
    throw new UserError(
      answer.actorKind === 'person'
        ? CONFIRM_WHO.ownAnswer(answer.byName)
        : CONFIRM_WHO.someoneElse(answer.byName),
    );
  if (!(await canEdit(answer.workItemId))) {
    throw new UserError('Confirming an answer needs the right to edit its work item.');
  }
  await recordConfirmation({ answerId, byAccountId: by.accountId, byName: by.name });
}
