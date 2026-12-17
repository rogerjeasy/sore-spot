/**
 * Follow-ups, as the rules see them: each sore spot's follow-up work items, with the
 * records and the evidence the lifecycle rule needs.
 */
import type {
  DeploymentEvidence,
  FollowUpEvaluation,
  FollowUpFact,
  SiteFacts,
} from '../../core/lifecycle';
import { evaluateFollowUp } from '../../core/lifecycle';
import type { EffectiveSettings } from '../../shared/settings';
import { readRecords } from '../jira/recordReader';
import { normalizeRepository } from '../../core/paths';
import { approvedCards } from '../store/catalogue/cards';
import { listEntriesOf } from '../store/catalogue/footprint';
import {
  findWorkItems,
  listRolesOf,
  listRolesOfWorkItems,
  saveWorkItem,
} from '../store/catalogue/workItems';
import { latestEvidence } from '../store/ledger/evidence';
import type { EvidenceRow, SoreSpotRow, WorkItemRow, WorkRoleRow } from '../store/rows';
import { noteChangeRecords } from './deploymentChanges';
import { refreshedRow } from './workItems';

export interface FollowUp {
  soreSpotId: string;
  role: WorkRoleRow;
  item: WorkItemRow;
  evaluation: FollowUpEvaluation;
}

export const siteFactsOf = (settings: EffectiveSettings): SiteFacts => ({
  hasCodeHost: settings.site.hasCodeHost,
  hasDeploymentInfo: settings.site.hasDeploymentInfo,
  installedAt: settings.site.installedAt,
});

export const toEvidence = (row: EvidenceRow): DeploymentEvidence => ({
  kind: row.kind,
  state: row.state,
  at: row.at,
  readHow: row.readHow,
  by: row.byAccountId || row.byName ? { accountId: row.byAccountId, name: row.byName } : undefined,
  deploymentSeq: row.deploymentSeq,
});

function toFact(
  role: WorkRoleRow,
  item: WorkItemRow,
  reviewed: boolean,
  evidence?: EvidenceRow,
): FollowUpFact {
  return {
    workItemId: item.id,
    key: item.itemKey,
    statusCategory: item.statusCategory,
    declined: item.declined,
    doneAt: item.doneAt,
    codeStatement: role.codeStatement,
    hasCommits: item.hasCommits ?? null,
    evidence: evidence ? toEvidence(evidence) : undefined,
    reopenedAt: item.reopenedAt,
    // On a reviewed sore spot, only a follow-up the owner approved can count towards healing.
    // One the marking rule linked since keeps it open until the owner approves it. Before the
    // review every role is proposed, and the rule's own unapproved state applies.
    ...(reviewed && role.status !== 'approved' ? { approved: false } : {}),
  };
}

/**
 * A linked work item counts as a follow-up once the owner has said so. Before the review,
 * every possible follow-up is treated as one, so that nothing unfinished is overlooked.
 */
function isFollowUpRole(role: WorkRoleRow, reviewed: boolean): boolean {
  if (role.role === 'follow_up') return true;
  return role.role === 'possible' && !reviewed;
}

/** Reads each follow-up from Jira, so that a decision never rests on a stale copy. */
async function refreshFromJira(ids: readonly string[], settings: EffectiveSettings): Promise<void> {
  const [records, cached] = await Promise.all([readRecords(ids, settings), findWorkItems(ids)]);
  const known = new Map(cached.map((item) => [item.id, item]));
  for (const record of records)
    await saveWorkItem(refreshedRow(record, settings, known.get(record.id)));
}

export interface LoadOptions {
  /**
   * Read each follow-up from Jira first, with the change records it was deployed by. Decisions
   * do; screens use the cached copy.
   */
  fresh?: boolean;
}

/**
 * The follow-ups whose approved places, across every sore spot they are an approved follow-up
 * of (and the ones loaded here), name more than one repository. A deployment record reads one
 * repository at a time, so for these only the owner's confirmation heals (lifecycle.ts).
 */
async function spanningRepositories(roles: readonly WorkRoleRow[]): Promise<Set<string>> {
  const itemIds = [...new Set(roles.map((role) => role.workItemId))];
  if (itemIds.length === 0) return new Set();
  const shared = (await listRolesOfWorkItems(itemIds)).filter(
    (role) => role.role === 'follow_up' && role.status === 'approved',
  );
  const all = [...roles, ...shared];
  const entries = await listEntriesOf([...new Set(all.map((role) => role.soreSpotId))]);
  const named = new Map<string, Set<string>>();
  for (const entry of entries) {
    const repository = normalizeRepository(entry.repository);
    if (entry.status !== 'approved' || !repository) continue;
    named.set(entry.soreSpotId, (named.get(entry.soreSpotId) ?? new Set()).add(repository));
  }
  const spans = new Set<string>();
  for (const id of itemIds) {
    const of = new Set(all.filter((role) => role.workItemId === id).map((role) => role.soreSpotId));
    const repositories = new Set(
      [...of].flatMap((soreSpotId) => [...(named.get(soreSpotId) ?? [])]),
    );
    if (repositories.size > 1) spans.add(id);
  }
  return spans;
}

/** Loads the follow-ups of these sore spots, each with the rule's verdict on it. */
export async function loadFollowUps(
  soreSpots: ReadonlyArray<Pick<SoreSpotRow, 'id'>>,
  settings: EffectiveSettings,
  options: LoadOptions = {},
): Promise<FollowUp[]> {
  const soreSpotIds = soreSpots.map((soreSpot) => soreSpot.id);
  const [roles, cards] = await Promise.all([listRolesOf(soreSpotIds), approvedCards(soreSpotIds)]);
  const reviewed = new Set(cards.map((card) => card.soreSpotId));
  const followUpRoles = roles.filter((role) => isFollowUpRole(role, reviewed.has(role.soreSpotId)));
  const itemIds = [...new Set(followUpRoles.map((role) => role.workItemId))];
  if (options.fresh) {
    await refreshFromJira(itemIds, settings);
    // Change records linked through "Deployments" are evidence too (E5), read as the app.
    await noteChangeRecords(soreSpotIds, 'app');
  }
  const [items, evidence, spanning] = await Promise.all([
    findWorkItems(itemIds),
    latestEvidence(itemIds),
    spanningRepositories(followUpRoles),
  ]);
  const itemById = new Map(items.map((item) => [item.id, item]));
  const evidenceById = new Map(evidence.map((row) => [row.workItemId, row]));
  const site = siteFactsOf(settings);
  return followUpRoles.flatMap((role) => {
    const item = itemById.get(role.workItemId);
    if (!item) return [];
    const reviewedSpot = reviewed.has(role.soreSpotId);
    const fact = {
      ...toFact(role, item, reviewedSpot, evidenceById.get(item.id)),
      ...(spanning.has(item.id) ? { spansRepositories: true } : {}),
    };
    return [{ soreSpotId: role.soreSpotId, role, item, evaluation: evaluateFollowUp(fact, site) }];
  });
}

export const isUnfinished = (followUp: FollowUp): boolean => !followUp.evaluation.counts;

/** Groups follow-ups by the sore spot they belong to. */
export function bySoreSpot(followUps: readonly FollowUp[]): Map<string, FollowUp[]> {
  const groups = new Map<string, FollowUp[]>();
  for (const followUp of followUps) {
    groups.set(followUp.soreSpotId, [...(groups.get(followUp.soreSpotId) ?? []), followUp]);
  }
  return groups;
}
