/** Reading a sore spot for its review page. */
import { receiptOf } from './receipts';
import { severityLevel } from '../../core/severity';
import { agentLineAt, isAnswerAsked } from '../../core/threshold';
import { isReportedFile } from '../../shared/domain';
import { evidenceLine } from '../../shared/evidenceWords';
import { realReview } from '../../shared/replay';
import type { EffectiveSettings } from '../../shared/settings';
import type {
  RenameView,
  ReviewListItem,
  ReviewPlace,
  ReviewRole,
  ReviewView,
  ReviewWords,
} from '../../shared/views/review';
import { canEdit } from '../jira/viewerReader';
import { replayDatesFor } from '../sample/status';
import { latestCard } from '../store/catalogue/cards';
import { listEntries, listEntriesOf } from '../store/catalogue/footprint';
import { renamesOf } from '../store/catalogue/renames';
import { findSoreSpot } from '../store/catalogue/soreSpots';
import { findWorkItems, listRoles } from '../store/catalogue/workItems';
import type {
  CardVersionRow,
  FootprintEntryRow,
  PlaceRenameRow,
  SoreSpotWithState,
  WorkItemRow,
  WorkRoleRow,
} from '../store/rows';
import type { FollowUp } from './followUps';
import { bySoreSpot, isUnfinished, loadFollowUps } from './followUps';
import { readDecided } from './acceptanceTerms';
import { historyOf } from './history';
import { readDrafting } from './drafter';
import { mayRead, readableIds } from './readers';
import { groupBy, toIncidentRef, toPerson, toWorkItemRef } from './refs';
import { UserError } from './workItems';

const toWords = (card: CardVersionRow | undefined): ReviewWords => ({
  whatHappened: card?.whatHappened ?? '',
  watchFor: card?.watchFor ?? '',
  approved: card?.status === 'approved',
  version: card?.version ?? 0,
  approvedBy: toPerson(card?.approvedByAccountId, card?.approvedByName),
  approvedAt: card?.approvedAt,
});

const toRename = (row: PlaceRenameRow): RenameView => ({
  id: row.id,
  from: row.fromPath,
  to: row.path,
  reportedBy: toPerson(row.reportedByAccountId, row.reportedByName),
  at: row.at,
});

const toPlace = (entry: FootprintEntryRow): ReviewPlace => ({
  id: entry.id,
  kind: entry.kind,
  path: entry.path,
  repository: entry.repository,
  serviceName: entry.serviceName,
  label: entry.label,
  reason: entry.reason,
  watchFor: entry.watchFor,
  status: entry.status,
  source: entry.source,
  addedBy: toPerson(entry.addedByAccountId, entry.addedByName),
  addedAt: entry.addedAt,
});

function toRole(role: WorkRoleRow, item: WorkItemRow, followUp?: FollowUp): ReviewRole {
  return {
    workItem: toWorkItemRef(item),
    statusName: item.statusName,
    statusCategory: item.statusCategory,
    role: role.role,
    codeStatement: role.codeStatement,
    proposed: role.status === 'proposed',
    verdict: followUp ? evidenceLine(followUp.evaluation) : undefined,
    declined: followUp?.evaluation.verdict === 'declined',
  };
}

async function rolesOf(
  soreSpot: SoreSpotWithState,
  settings: EffectiveSettings,
): Promise<ReviewRole[]> {
  const [roles, followUps] = await Promise.all([
    listRoles(soreSpot.id),
    loadFollowUps([soreSpot], settings),
  ]);
  const items = new Map(
    (await findWorkItems(roles.map((role) => role.workItemId))).map((item) => [item.id, item]),
  );
  const followUpOf = new Map(followUps.map((followUp) => [followUp.item.id, followUp]));
  return roles.flatMap((role) => {
    const item = items.get(role.workItemId);
    return item ? [toRole(role, item, followUpOf.get(item.id))] : [];
  });
}

const restrictedLine = (team: string): string =>
  `Only people who may see this incident in Jira can read its sore spot. Ask ${team}.`;

/** What a list shows of a sore spot the viewer may not read: that it exists, and whom to ask. */
const RESTRICTED_TITLE = 'An incident you cannot see';

export async function readReview(
  soreSpotId: string,
  settings: EffectiveSettings,
): Promise<ReviewView> {
  const soreSpot = await findSoreSpot(soreSpotId);
  if (!soreSpot) throw new UserError('This sore spot no longer exists.');
  if (!(await mayRead(soreSpot))) throw new UserError(restrictedLine(soreSpot.team));
  // Set before the history is put into words: its lines name dates too.
  const clock = await replayDatesFor(soreSpot.world);
  const [card, roles, entries, history, canDecide, decided, drafting, renames, receipt] =
    await Promise.all([
      latestCard(soreSpotId),
      rolesOf(soreSpot, settings),
      listEntries(soreSpotId),
      historyOf(soreSpotId),
      canEdit(soreSpot.incidentId),
      readDecided(soreSpot),
      readDrafting(soreSpotId, settings),
      renamesOf(soreSpotId),
      receiptOf(soreSpot, settings),
    ]);
  const level = severityLevel(soreSpot, settings.priorityOrder);
  return realReview(
    {
      soreSpotId,
      state: soreSpot.state,
      world: soreSpot.world,
      incident: toIncidentRef(soreSpot),
      priorityName: soreSpot.priorityName,
      answerAsked: isAnswerAsked(level, settings),
      agentLine: agentLineAt(level, settings),
      team: soreSpot.team,
      audience: soreSpot.audience,
      hasSecurityLevel: soreSpot.hasSecurityLevel,
      stopgap: soreSpot.stopgap,
      owner: toPerson(soreSpot.ownerAccountId, soreSpot.ownerName),
      words: toWords(card),
      roles,
      places: entries.filter((entry) => entry.status !== 'removed').map(toPlace),
      history,
      canDecide,
      decided,
      // The draft's words are the owner's working material: only someone who may decide sees them.
      drafting: canDecide ? drafting : { ...drafting, latest: undefined, failed: undefined },
      renames: renames.filter((row) => row.status === 'proposed').map(toRename),
      extras: settings.extras,
      receipt,
    },
    clock,
  );
}

/** Rows for the board's lists of sore spots: to review, open, and history. */
export async function toListItems(
  soreSpots: readonly SoreSpotWithState[],
  settings: EffectiveSettings,
): Promise<ReviewListItem[]> {
  const ids = soreSpots.map((soreSpot) => soreSpot.id);
  const [followUps, entries, readable] = await Promise.all([
    loadFollowUps(soreSpots, settings),
    listEntriesOf(ids),
    readableIds(soreSpots),
  ]);
  const followUpsOf = bySoreSpot(followUps);
  const entriesOf = groupBy(entries, (entry) => entry.soreSpotId);
  return soreSpots.map((soreSpot) => {
    const shared = {
      soreSpotId: soreSpot.id,
      state: soreSpot.state,
      world: soreSpot.world,
      team: soreSpot.team,
      unfinished: (followUpsOf.get(soreSpot.id) ?? []).filter(isUnfinished).length,
    };
    if (!readable.has(soreSpot.id)) {
      // Nothing of the incident leaves the server: no id, no key, no date.
      const incident = { id: '', key: '', title: RESTRICTED_TITLE, occurredAt: '' };
      return { ...shared, incident, restricted: true, services: [] };
    }
    return {
      ...shared,
      incident: toIncidentRef(soreSpot),
      restricted: false,
      owner: toPerson(soreSpot.ownerAccountId, soreSpot.ownerName),
      services: (entriesOf.get(soreSpot.id) ?? []).flatMap((entry) => entry.serviceName ?? []),
      reportedFiles: (entriesOf.get(soreSpot.id) ?? []).filter(isReportedFile).length,
    };
  });
}
