/** Proposed files waiting for the incident's owner, from every sore spot, in one pass. */
import type { ProposalSource } from '../../core/proposals';
import type { SoreSpotState, World } from '../domain';
import type { PersonRef, WorkItemRef } from './card';

export interface ProposalFile {
  id: string;
  path: string;
  repository?: string;
  source: ProposalSource;
  /** The line kept with the file: the pull request or the past commits that proposed it. */
  reason?: string;
  /** For a coding agent's report: whom the agent worked for. */
  addedBy?: PersonRef;
  addedAt: string;
}

/** The card's words as they stand: approved, drafted by the model, or none yet. */
export interface ProposalWords {
  whatHappened: string;
  watchFor: string;
  approved: boolean;
}

export interface ProposalItem {
  soreSpotId: string;
  state: SoreSpotState;
  world: World;
  incident: WorkItemRef & { occurredAt: string };
  owner?: PersonRef;
  /** The viewer is the incident's owner, not only someone who may edit it. */
  yours: boolean;
  /** Its unfinished follow-ups; an incident or an alert linked as work is not one. */
  followUps: WorkItemRef[];
  /** Unfinished follow-ups the viewer may not open in Jira: counted, never named. */
  hiddenFollowUps?: number;
  files: ProposalFile[];
  words?: ProposalWords;
}

export interface ProposalsView {
  items: ProposalItem[];
  /** Incidents with files waiting that were not checked for this viewer: past what one look asks. */
  notChecked: number;
}

/** What a person approves: per sore spot, the files they saw on screen. */
export interface ProposalApproval {
  soreSpotId: string;
  entryIds: string[];
}
