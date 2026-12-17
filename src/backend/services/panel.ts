/** Everything the panel on one work item shows, in one read. */
import { wasWaitingOf } from '../../core/wasWaiting';
import type { Actor } from '../../shared/domain';
import { formatDate } from '../../shared/format';
import { realDate } from '../../shared/replay';
import type { EffectiveSettings } from '../../shared/settings';
import type { IncidentPanel, PanelView, WasWaitingItem } from '../../shared/views/panel';
import { canEdit } from '../jira/viewerReader';
import { replayDatesFor } from '../sample/status';
import { findSoreSpot, findSoreSpotByIncident } from '../store/catalogue/soreSpots';
import { findWorkItem, findWorkItems } from '../store/catalogue/workItems';
import { latestEvidence } from '../store/ledger/evidence';
import { listReleasedOf, listWaitingOf } from '../store/ledger/waiting';
import type { WaitingEntryRow } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { toWaitingItems } from './board';
import { check } from './check';
import { isUnfinished, loadFollowUps } from './followUps';
import { historyOf } from './history';
import { readPressurePanel } from './pressurePanel';
import { proofsOf } from './proofs';
import { visibleToViewer } from './readers';

/** "Healed 15 December 2026. PAY-311 · deployed 15 December." */
async function healedLine(soreSpotId: string, healedAt: string): Promise<string> {
  const history = await historyOf(soreSpotId);
  const healing = [...history].reverse().find((entry) => entry.state === 'healed');
  return [`Healed ${formatDate(healedAt)}.`, ...(healing?.lines ?? [])].join(' ');
}

async function incidentPanel(
  issueId: string,
  settings: EffectiveSettings,
): Promise<IncidentPanel | undefined> {
  const row = await findSoreSpotByIncident(issueId);
  const soreSpot = row ? await findSoreSpot(row.id) : undefined;
  if (!soreSpot) return undefined;
  const clock = await replayDatesFor(soreSpot.world);
  const [followUps, canReview] = await Promise.all([
    loadFollowUps([soreSpot], settings),
    canEdit(issueId),
  ]);
  return {
    soreSpotId: soreSpot.id,
    state: soreSpot.state,
    stateAt: realDate(soreSpot.stateAt, clock),
    world: soreSpot.world,
    unfinished: followUps.filter(isUnfinished).length,
    healedLine:
      soreSpot.state === 'healed' ? await healedLine(soreSpot.id, soreSpot.stateAt) : undefined,
    canReview,
  };
}

/** Only the waiting rows whose work item and follow-up the viewer may both open in Jira. */
async function visibleRows(rows: readonly WaitingEntryRow[]): Promise<WaitingEntryRow[]> {
  if (rows.length === 0) return [];
  return (await visibleToViewer([], rows)).waiting;
}

/**
 * Follow-ups this work item waited for, that shipped and let it go: only those the viewer may
 * open, and of them only the key and the day, which is all the panel says.
 */
async function wasWaiting(issueId: string): Promise<WasWaitingItem[]> {
  const released = await visibleRows(await listReleasedOf(issueId));
  if (released.length === 0) return [];
  const followUpIds = [...new Set(released.map((entry) => entry.followUpId))];
  const [evidence, items] = await Promise.all([
    latestEvidence(followUpIds),
    findWorkItems(followUpIds),
  ]);
  const keyOf = new Map(items.map((item) => [item.id, item.itemKey]));
  return wasWaitingOf(released, evidence).flatMap(({ followUpId, shippedAt }) => {
    const key = keyOf.get(followUpId);
    return key ? [{ followUp: { id: followUpId, key }, shippedAt }] : [];
  });
}

export interface PanelRequest {
  issueId: string;
  issueKey: string;
  viewer: Actor;
  /** Files a person names on the panel. They make this the work item's check. */
  paths?: readonly string[];
  repository?: string;
}

export async function readPanel(request: PanelRequest): Promise<PanelView> {
  const settings = await readSettings();
  // The check runs first: it reads the work item as the viewer and remembers it.
  const result = await check({
    actor: request.viewer,
    surface: 'panel',
    workItemKey: request.issueKey,
    paths: request.paths ?? [],
    repository: request.repository,
    readers: ['user'],
  });
  const item = await findWorkItem(request.issueId);
  const [incident, pressure, waiting, proofs, released] = await Promise.all([
    incidentPanel(request.issueId, settings),
    item ? readPressurePanel(item, settings) : undefined,
    listWaitingOf(request.issueId).then(visibleRows),
    proofsOf(request.issueId),
    wasWaiting(request.issueId),
  ]);
  return {
    workItem: result.workItem ?? { id: request.issueId, key: request.issueKey, title: '' },
    incident,
    proofs,
    pressure,
    check: result,
    waiting: await toWaitingItems(waiting),
    wasWaiting: released,
  };
}
