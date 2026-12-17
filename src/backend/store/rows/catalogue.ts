/** Catalogue rows: sore spots and everything that describes them. */
import type {
  Audience,
  CodeStatement,
  EntrySource,
  EntryStatus,
  FootprintKind,
  Origin,
  SoreSpotState,
  StatusCategory,
  World,
  WorkRoleKind,
} from '../../../shared/domain';

export interface SoreSpotRow {
  id: string;
  incidentId: string;
  incidentKey: string;
  incidentTitle: string;
  projectKey: string;
  priorityName?: string;
  isMajor: boolean;
  hasSecurityLevel: boolean;
  occurredAt: string;
  resolvedAt?: string;
  ownerAccountId?: string;
  ownerName?: string;
  team: string;
  audience: Audience;
  stopgap?: string;
  world: World;
  origin: Origin;
  createdAt: string;
}

/** A sore spot joined to its latest transition. */
export interface SoreSpotWithState extends SoreSpotRow {
  state: SoreSpotState;
  stateAt: string;
}

export interface CardVersionRow {
  id: string;
  soreSpotId: string;
  version: number;
  whatHappened: string;
  watchFor: string;
  incidentTitle: string;
  status: 'draft' | 'approved';
  authorAccountId?: string;
  authorName?: string;
  approvedByAccountId?: string;
  approvedByName?: string;
  approvedAt?: string;
  createdAt: string;
}

export interface FootprintEntryRow {
  id: string;
  soreSpotId: string;
  kind: FootprintKind;
  placeKey: string;
  repository?: string;
  path?: string;
  serviceName?: string;
  serviceKey?: string;
  label?: string;
  reason?: string;
  watchFor?: string;
  source: EntrySource;
  status: EntryStatus;
  addedByAccountId?: string;
  addedByName?: string;
  addedAt: string;
}

export interface WorkRoleRow {
  id: string;
  soreSpotId: string;
  workItemId: string;
  role: WorkRoleKind;
  codeStatement: CodeStatement;
  status: 'proposed' | 'approved';
  createdAt: string;
  /**
   * When a merged pull request last named this work item, from a repository this sore spot's
   * places allow (the bridge's scope). A deployment before it did not ship that change, so it
   * no longer counts for this follow-up. Kept per role: one repository's merge never holds back
   * another repository's sore spot.
   */
  codeChangedAt?: string;
}

/** Sore Spot's cached copy of a Jira work item. Jira stays the authority. */
export interface WorkItemRow {
  id: string;
  itemKey: string;
  title: string;
  projectKey: string;
  issueType?: string;
  statusName: string;
  statusCategory: StatusCategory;
  declined: boolean;
  priorityName?: string;
  assigneeAccountId?: string;
  assigneeName?: string;
  hasCommits?: boolean;
  createdAt: string;
  doneAt?: string;
  /**
   * When Sore Spot last saw this work item leave Done. A deployment before it shipped the
   * work as it was then, not as it is now, so it no longer counts.
   */
  reopenedAt?: string;
  world: World;
  refreshedAt: string;
}

export interface ChainSnapshotRow {
  id: string;
  soreSpotId: string;
  readByAccountId?: string;
  source: 'graph' | 'jira';
  payload: unknown;
  readAt: string;
}

export interface KnownFileRow {
  id: string;
  repository: string;
  path: string;
  label?: string;
  world: World;
}

/** open: waiting for an agent. taken: an agent has the brief. reported: proposals are in. */
export type HuntStatus = 'open' | 'taken' | 'reported' | 'closed';

export interface HuntRow {
  id: string;
  soreSpotId: string;
  status: HuntStatus;
  requestedByAccountId?: string;
  requestedByName?: string;
  requestedAt: string;
  takenByAccountId?: string;
  takenAt?: string;
  reportedAt?: string;
  proposed: number;
  world: World;
}

export type RenameStatus = 'proposed' | 'approved' | 'rejected';

export interface PlaceRenameRow {
  id: string;
  entryId: string;
  soreSpotId: string;
  fromPath: string;
  path: string;
  repository?: string;
  status: RenameStatus;
  reportedByAccountId?: string;
  reportedByName?: string;
  at: string;
  decidedByAccountId?: string;
  decidedByName?: string;
  decidedAt?: string;
}

export interface ModelDraftRow {
  id: string;
  soreSpotId: string;
  status: 'pending' | 'done' | 'failed';
  model?: string;
  whatHappened?: string;
  watchFor?: string;
  signs?: string;
  error?: string;
  requestedByAccountId?: string;
  requestedByName?: string;
  requestedAt: string;
  doneAt?: string;
}
