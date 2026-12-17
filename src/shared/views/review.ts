/** The incident owner's review: the only work Sore Spot asks of anyone. */
import type { EndedHow } from '../historyWords';
import type { HealingReceipt } from './receipt';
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
  /** A follow-up closed without being done: it never counts, and its risk can be accepted. */
  declined: boolean;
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
  /** For a healing: whether a deployment ended it, or Done before install, or Done alone. */
  ended?: EndedHow;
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
  /** For an accepted or retired sore spot: what was decided, by whom, and why. */
  decided?: DecidedView;
  drafting: DraftingView;
  /** Renames reported for this sore spot's places, not yet decided. */
  renames: RenameView[];
  /** The site shows the extras: the proof, renames, accepted and retired. */
  extras: boolean;
  /** For a healed sore spot: what it cost while open, and whether its cure held. */
  receipt?: HealingReceipt;
}

/** The model's draft of the words, and whether the owner may ask for another. */
export interface DraftingView {
  on: boolean;
  used: number;
  cap: number;
  pending: boolean;
  /** A plain line when the last draft failed. The cause stays in the app's logs. */
  failed?: string;
  latest?: {
    whatHappened: string;
    watchFor: string;
    signs: string;
    model: string;
    at: string;
  };
}

/** What a named person decided when they accepted a risk or retired a sore spot. */
export interface DecidedView {
  state: 'accepted' | 'retired';
  by?: PersonRef;
  reason: string;
  /** The review date of an accepted risk. */
  until?: string;
  /** The follow-ups whose risk was accepted. */
  followUps?: WorkItemRef[];
}

export interface AcceptInput {
  soreSpotId: string;
  /** The review date, as YYYY-MM-DD. */
  until: string;
  reason: string;
}

export interface RetireInput {
  soreSpotId: string;
  reason: string;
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

/** A renamed file an agent reported, waiting for the owner to confirm it. */
export interface RenameView {
  id: string;
  from: string;
  to: string;
  reportedBy?: PersonRef;
  at: string;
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
  /** Once approved, changing which work counts as a follow-up or removing a place needs a reason. */
  changeReason?: string;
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
