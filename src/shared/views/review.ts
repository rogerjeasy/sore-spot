/** The incident owner's review: the only work Sore Spot asks of anyone. */
import type {
  AgentLine,
  Audience,
  CodeStatement,
  EntrySource,
  EntryStatus,
  FootprintKind,
  SoreSpotState,
  StatusCategory,
  WorkRoleKind,
  World,
} from '../domain';
import type { PersonRef, WorkItemRef } from './card';

export interface ReviewRole {
  workItem: WorkItemRef;
  statusName: string;
  statusCategory: StatusCategory;
  role: WorkRoleKind;
  codeStatement: CodeStatement;
  /** The role was proposed from records and nobody has confirmed it yet. */
  proposed: boolean;
  /** How the rule reads this follow-up now, in words. */
  verdict?: string;
}

export interface ReviewPlace {
  id: string;
  kind: FootprintKind;
  path?: string;
  repository?: string;
  serviceName?: string;
  label?: string;
  reason?: string;
  watchFor?: string;
  status: EntryStatus;
  source: EntrySource;
  addedBy?: PersonRef;
  addedAt: string;
}

/** One line of a sore spot's history: a change of state or a named decision. */
export interface HistoryEntry {
  at: string;
  /** Set when the entry is a change of state. */
  state?: SoreSpotState;
  title: string;
  lines: string[];
  by?: PersonRef;
}

export interface ReviewWords {
  whatHappened: string;
  watchFor: string;
  approved: boolean;
  version: number;
  approvedBy?: PersonRef;
  approvedAt?: string;
}

export interface ReviewView {
  soreSpotId: string;
  state: SoreSpotState;
  world: World;
  incident: WorkItemRef & { occurredAt: string };
  priorityName?: string;
  /** Whether an answer is asked for at this incident's severity, and of whom. */
  answerAsked: boolean;
  agentLine: AgentLine;
  team: string;
  audience: Audience;
  hasSecurityLevel: boolean;
  stopgap?: string;
  owner?: PersonRef;
  words: ReviewWords;
  roles: ReviewRole[];
  places: ReviewPlace[];
  history: HistoryEntry[];
  /** The viewer may edit the incident, and so may decide about its sore spot. */
  canDecide: boolean;
}

export interface RoleInput {
  workItemId: string;
  role: WorkRoleKind;
  codeStatement: CodeStatement;
}

export interface FileInput {
  path: string;
  repository?: string;
  label?: string;
}

export interface RhymeInput extends FileInput {
  /** One line: why the same cause lives here. */
  reason: string;
  watchFor?: string;
}

export interface ReviewInput {
  soreSpotId: string;
  whatHappened: string;
  watchFor: string;
  team: string;
  audience: Audience;
  stopgap?: string;
  roles: RoleInput[];
  files: FileInput[];
  rhymes: RhymeInput[];
}

/** One row of the "To review" list. */
export interface ReviewListItem {
  soreSpotId: string;
  state: SoreSpotState;
  world: World;
  incident: WorkItemRef & { occurredAt: string };
  /** The team to ask. Shown to everyone, as on every form of the card. */
  team: string;
  /** True when the viewer is outside a limited audience: the story is left out. */
  restricted: boolean;
  owner?: PersonRef;
  unfinished: number;
  services: string[];
  /** Files an agent reported as changed by the fix, waiting for the owner to approve. */
  reportedFiles?: number;
}
