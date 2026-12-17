/**
 * The lozenge Jira shows on the panel's collapsed header, so a sore spot is noticed before
 * anyone opens the panel. Jira asks for it on the first render and each time the panel is
 * collapsed (the issue context's dynamic properties). It reads Sore Spot's own rows only; the
 * status itself is chosen by a pure function (shared/panelStatus).
 */
import { severityLevel } from '../../core/severity';
import { isAnswerAsked } from '../../core/threshold';
import type { PanelStatusFacts, StatusTone } from '../../shared/panelStatus';
import { panelStatus } from '../../shared/panelStatus';
import type { EffectiveSettings } from '../../shared/settings';
import { findSoreSpotByIncident, findSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItems, listRolesOfWorkItems } from '../store/catalogue/workItems';
import { currentAnswersOfChange } from '../store/ledger/answers';
import { touchesOfChange } from '../store/ledger/touches';
import { listWaitingOf } from '../store/ledger/waiting';
import type { SoreSpotWithState } from '../store/rows';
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

/** A change of this work touched an open sore spot that asks, and gave no answer to it. */
function answerNeeded(
  touched: readonly SoreSpotWithState[],
  answered: ReadonlySet<string>,
  settings: EffectiveSettings,
): boolean {
  return touched.some(
    (soreSpot) =>
      soreSpot.state === 'open' &&
      !answered.has(soreSpot.id) &&
      isAnswerAsked(severityLevel(soreSpot, settings.priorityOrder), settings),
  );
}

/** This work is a follow-up of an open sore spot, done in Jira, and its deployment does not count yet. */
async function doneNotDeployed(
  issueId: string,
  promised: readonly SoreSpotWithState[],
  settings: EffectiveSettings,
): Promise<boolean> {
  const open = promised.filter(isOpen);
  if (!open.length) return false;
  const own = (await loadFollowUps(open, settings)).find((each) => each.item.id === issueId);
  return Boolean(
    own && !own.evaluation.counts && !own.item.declined && own.item.statusCategory === 'done',
  );
}

/** Every sore spot this work is the incident or a follow-up of has ended, and one healed. */
const allHealed = (soreSpots: readonly SoreSpotWithState[]): boolean =>
  soreSpots.some((soreSpot) => soreSpot.state === 'healed') &&
  soreSpots.every((soreSpot) => soreSpot.state === 'healed' || soreSpot.state === 'retired');

async function factsOf(issueId: string): Promise<PanelStatusFacts> {
  const changeKey = changeKeyOf(issueId);
  const [settings, own, roles, touches, answers, waitingOn] = await Promise.all([
    readSettings(),
    findSoreSpotByIncident(issueId),
    listRolesOfWorkItems([issueId]),
    touchesOfChange(changeKey),
    currentAnswersOfChange(changeKey),
    waitingKeys(issueId),
  ]);
  const promisedIds = roles
    .filter((role) => role.role === 'follow_up' || role.role === 'possible')
    .map((role) => role.soreSpotId);
  const touchedIds = touches.map((touch) => touch.soreSpotId);
  const ids = [...new Set([own?.id ?? [], promisedIds, touchedIds].flat())];
  const soreSpots = await findSoreSpots(ids);
  const inIds = (wanted: readonly string[]) =>
    soreSpots.filter((soreSpot) => wanted.includes(soreSpot.id));
  return {
    waitingOn,
    answerNeeded: answerNeeded(
      inIds(touchedIds),
      new Set(answers.map((answer) => answer.soreSpotId)),
      settings,
    ),
    doneNotDeployed: await doneNotDeployed(issueId, inIds(promisedIds), settings),
    open: soreSpots.filter(isOpen).length,
    toReview: soreSpots.filter((soreSpot) => soreSpot.state === 'proposed').length,
    healed: allHealed(inIds([own?.id ?? [], promisedIds].flat())),
  };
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
