/**
 * The lozenge Jira shows on the panel's collapsed header, so a sore spot is noticed before
 * anyone opens the panel. Jira asks for it on the first render and each time the panel is
 * collapsed (the issue context's dynamic properties). It reads Sore Spot's own rows only; the
 * status itself is chosen by a pure function (shared/panelStatus).
 */
import { severityLevel } from '../../core/severity';
import { isAnswerAcceptable, isAnswerAsked } from '../../core/threshold';
import type { OwnState, PanelStatusFacts, StatusTone } from '../../shared/panelStatus';
import { panelStatus } from '../../shared/panelStatus';
import type { EffectiveSettings } from '../../shared/settings';
import { findSoreSpotByIncident, findSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItems, listRolesOfWorkItems } from '../store/catalogue/workItems';
import { confirmationsOf, currentAnswersOfChange } from '../store/ledger/answers';
import { touchesOfChange } from '../store/ledger/touches';
import { listWaitingOf } from '../store/ledger/waiting';
import type { AnswerRow, SoreSpotWithState } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { changeKeyOf } from './changes';
import { loadFollowUps } from './followUps';

export interface PanelStatusReply {
  status?: { type: 'lozenge'; value: { label: string; type: StatusTone } };
}

const isOpen = (soreSpot: SoreSpotWithState): boolean =>
  soreSpot.state === 'open' || soreSpot.state === 'accepted';

/** Said instead of a key the lozenge may not show: anyone who sees the work item reads it. */
const UNNAMED = 'a follow-up';

/**
 * The keys of the follow-ups this work waits for. The lozenge is read as the app, so a key is
 * named only where its sore spot is shared within the site; any other is "a follow-up".
 */
async function waitingKeys(issueId: string): Promise<string[]> {
  const waiting = await listWaitingOf(issueId);
  if (!waiting.length) return [];
  const [items, soreSpots] = await Promise.all([
    findWorkItems([...new Set(waiting.map((entry) => entry.followUpId))]),
    findSoreSpots([...new Set(waiting.map((entry) => entry.soreSpotId))]),
  ]);
  const shared = new Set(
    soreSpots.filter((soreSpot) => soreSpot.audience === 'shared').map((soreSpot) => soreSpot.id),
  );
  const keyOf = new Map(items.map((item) => [item.id, item.itemKey]));
  const keys = waiting.map((entry) =>
    shared.has(entry.soreSpotId) ? (keyOf.get(entry.followUpId) ?? UNNAMED) : UNNAMED,
  );
  return [...new Set(keys)];
}

/** Open sore spots of other incidents a change of this work touched, and where each answer stands. */
async function othersOf(
  touched: readonly SoreSpotWithState[],
  answers: readonly AnswerRow[],
  settings: EffectiveSettings,
): Promise<PanelStatusFacts['others']> {
  const open = touched.filter(isOpen);
  const ids = new Set(open.map((soreSpot) => soreSpot.id));
  const given = answers.filter((answer) => ids.has(answer.soreSpotId));
  const confirmed = new Set(
    (await confirmationsOf(given.map((answer) => answer.id))).map((row) => row.answerId),
  );
  const stands = (answer: AnswerRow): boolean =>
    isAnswerAcceptable({
      actorKind: answer.actorKind,
      neededConfirmation: answer.neededConfirmation,
      confirmed: confirmed.has(answer.id),
    });
  const answered = new Set(given.map((answer) => answer.soreSpotId));
  return {
    open: open.length,
    answerNeeded: open.some(
      (soreSpot) =>
        soreSpot.state === 'open' &&
        !answered.has(soreSpot.id) &&
        isAnswerAsked(severityLevel(soreSpot, settings.priorityOrder), settings),
    ),
    toConfirm: given.filter((answer) => !stands(answer)).length,
    answered: given.filter(stands).length,
  };
}

/** A follow-up's own state, as its open panel says it: shipped, done but not deployed, or not deployed. */
async function followUpState(
  issueId: string,
  own: readonly SoreSpotWithState[],
  settings: EffectiveSettings,
): Promise<OwnState | undefined> {
  if (!own.length) return undefined;
  const followUp = (await loadFollowUps(own, settings)).find((each) => each.item.id === issueId);
  if (!followUp) return undefined;
  if (followUp.evaluation.counts) return 'shipped';
  if (!followUp.item.declined && followUp.item.statusCategory === 'done') return 'doneNotDeployed';
  return 'notDeployed';
}

/** Every sore spot this work is a follow-up of has ended, and one healed. */
const allHealed = (soreSpots: readonly SoreSpotWithState[]): boolean =>
  soreSpots.some((soreSpot) => soreSpot.state === 'healed') &&
  soreSpots.every((soreSpot) => soreSpot.state === 'healed' || soreSpot.state === 'retired');

/** An incident's own sore spot, in the open panel's words. */
function incidentState(soreSpot: SoreSpotWithState | undefined): OwnState | undefined {
  if (!soreSpot) return undefined;
  if (soreSpot.state === 'proposed') return 'toReview';
  if (soreSpot.state === 'healed') return 'healed';
  return isOpen(soreSpot) ? 'soreSpot' : undefined;
}

/**
 * This work item's own state, in the open panel's order: as a follow-up first, then as an
 * incident. A follow-up the rule cannot read yet still says healed when its sore spots did.
 */
async function ownState(
  issueId: string,
  incident: SoreSpotWithState | undefined,
  promised: readonly SoreSpotWithState[],
  settings: EffectiveSettings,
): Promise<OwnState | undefined> {
  const asFollowUp = await followUpState(issueId, promised, settings);
  if (asFollowUp) return asFollowUp;
  if (incident) return incidentState(incident);
  return allHealed(promised) ? 'healed' : undefined;
}

async function factsOf(issueId: string): Promise<PanelStatusFacts> {
  const changeKey = changeKeyOf(issueId);
  const [settings, incident, roles, touches, answers, waitingOn] = await Promise.all([
    readSettings(),
    findSoreSpotByIncident(issueId),
    listRolesOfWorkItems([issueId]),
    touchesOfChange(changeKey),
    currentAnswersOfChange(changeKey),
    waitingKeys(issueId),
  ]);
  const promisedIds = new Set(
    roles
      .filter((role) => role.role === 'follow_up' || role.role === 'possible')
      .map((role) => role.soreSpotId),
  );
  const ownIds = new Set([...promisedIds, ...(incident ? [incident.id] : [])]);
  const touchedIds = new Set(
    touches.map((touch) => touch.soreSpotId).filter((id) => !ownIds.has(id)),
  );
  const soreSpots = await findSoreSpots([...new Set([...ownIds, ...touchedIds])]);
  const inIds = (wanted: ReadonlySet<string>) =>
    soreSpots.filter((soreSpot) => wanted.has(soreSpot.id));
  const [own, others] = await Promise.all([
    ownState(
      issueId,
      soreSpots.find((soreSpot) => soreSpot.id === incident?.id),
      inIds(promisedIds),
      settings,
    ),
    othersOf(inIds(touchedIds), answers, settings),
  ]);
  return { waitingOn, own, others };
}

export async function panelStatusOf(issueId: string): Promise<PanelStatusReply> {
  const status = panelStatus(await factsOf(issueId));
  return status
    ? { status: { type: 'lozenge', value: { label: status.label, type: status.tone } } }
    : {};
}

interface ContextPayload {
  extension?: { issue?: { id?: string | number } };
}

/** The function Jira calls for the panel's dynamic properties. A failure shows no lozenge. */
export async function panelStatusHandler(payload: ContextPayload): Promise<PanelStatusReply> {
  const issueId = payload?.extension?.issue?.id;
  if (issueId === undefined) return {};
  try {
    return await panelStatusOf(String(issueId));
  } catch (error) {
    console.warn('The panel status could not be read.', error);
    return {};
  }
}
