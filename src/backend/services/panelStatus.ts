/**
 * The lozenge Jira shows on the panel's collapsed header, so a sore spot is noticed before
 * anyone opens the panel. Jira asks for it on the first render and each time the panel is
 * collapsed (the issue context's dynamic properties). It reads Sore Spot's own rows only.
 */
import type { SoreSpotState } from '../../shared/domain';
import { PANEL_STATUS } from '../../shared/words';
import { findSoreSpotByIncident, findSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { listWaitingOf } from '../store/ledger/waiting';

/**
 * Jira's lozenge colours for a dynamic status, the same as on every Sore Spot screen: open is
 * red, waiting is yellow, healed is green, and a proposal nobody has reviewed yet is grey.
 */
type LozengeType = 'default' | 'inprogress' | 'moved' | 'new' | 'removed' | 'success';

export interface PanelStatus {
  status?: { type: 'lozenge'; value: { label: string; type: LozengeType } };
}

const lozenge = (label: string, type: LozengeType): PanelStatus => ({
  status: { type: 'lozenge', value: { label, type } },
});

/** Several sore spots behind one work item: the one that still speaks wins. */
function fromStates(states: readonly SoreSpotState[]): PanelStatus {
  if (states.some((state) => state === 'open' || state === 'accepted'))
    return lozenge(PANEL_STATUS.open, 'removed');
  if (states.includes('proposed')) return lozenge(PANEL_STATUS.review, 'default');
  if (states.length && states.every((state) => state === 'healed' || state === 'retired'))
    return states.includes('healed') ? lozenge(PANEL_STATUS.healed, 'success') : {};
  return {};
}

async function statesFor(issueId: string): Promise<SoreSpotState[]> {
  const [own, roles] = await Promise.all([
    findSoreSpotByIncident(issueId),
    listRolesOfWorkItems([issueId]),
  ]);
  const promised = roles.filter((role) => role.role === 'follow_up' || role.role === 'possible');
  const ids = [...new Set([own?.id ?? [], promised.map((role) => role.soreSpotId)].flat())];
  return (await findSoreSpots(ids)).map((soreSpot) => soreSpot.state);
}

export async function panelStatusOf(issueId: string): Promise<PanelStatus> {
  const [states, waiting] = await Promise.all([statesFor(issueId), listWaitingOf(issueId)]);
  if (waiting.length) return lozenge(PANEL_STATUS.waiting, 'moved');
  return fromStates(states);
}

interface ContextPayload {
  extension?: { issue?: { id?: string | number } };
}

/** The function Jira calls for the panel's dynamic properties. A failure shows no lozenge. */
export async function panelStatusHandler(payload: ContextPayload): Promise<PanelStatus> {
  const issueId = payload?.extension?.issue?.id;
  if (issueId === undefined) return {};
  try {
    return await panelStatusOf(String(issueId));
  } catch (error) {
    console.warn('The panel status could not be read.', error);
    return {};
  }
}
