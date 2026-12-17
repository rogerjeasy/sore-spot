/**
 * The shapes the action reads and sends. Only what it uses: GitHub's payloads say much more.
 * The bridge's own shapes live in src/shared/bridge; the tests hold the two together.
 */
export interface PullRequest {
  number: number;
  title?: string;
  html_url?: string;
  merged?: boolean;
  /** How many files the pull request changes, as the event says: GitHub lists at most 3,000. */
  changed_files?: number;
  head?: { ref?: string; sha?: string };
  /** The author. Sent with a check only to count distinct people: Sore Spot keeps a hash. */
  user?: { login?: string };
  /** The label "agent" says a coding agent made it. */
  labels?: Array<{ name?: string } | null>;
  /** How many commits it has, as the event says: GitHub lists at most 250. */
  commits?: number;
}

export interface GitHubEvent {
  action?: string;
  pull_request?: PullRequest;
  head_commit?: { message?: string } | null;
  commits?: Array<{ message?: string }>;
  workflow_run?: { head_branch?: string; display_title?: string };
}

export interface ChangedFile {
  filename: string;
  /** added, removed, modified, renamed, copied, changed or unchanged */
  status?: string;
  previous_filename?: string;
}

export interface Change {
  paths: string[];
  renames: Array<{ from: string; to: string }>;
  /** What the pull request left in place: never a removed file. */
  kept: string[];
}

export type Outcome = 'nothing' | 'note' | 'answer_needed' | 'waiting' | 'cure' | 'hands_off';

export interface BridgeCard {
  soreSpotId: string;
  lines: string[];
  answerable: boolean;
  /** The pull request is this sore spot's own follow-up: "the follow-up's fix" may answer. */
  cure?: boolean;
  answer?: { kind: string; line: string; unconfirmed: boolean; confirmedOn?: string };
}

export interface CheckReply {
  kind: 'check';
  outcome: Outcome;
  passes: boolean;
  summary: string;
  cards: BridgeCard[];
  workItemKey?: string;
  workItemLink?: string;
}

export interface FixFilesReply {
  kind: 'fix_files';
  soreSpots: number;
  proposed: number;
}

export interface BackfillReply {
  kind: 'backfill';
  keysSeen: number;
  matched: number;
  filesProposed: number;
  ignored: number;
}

export interface BackfillKeysReply {
  kind: 'backfill_keys';
  asked: number;
  keys: string[];
  refs: string[];
}

export interface BackfillHitsReply {
  kind: 'backfill_hits';
  changesSeen: number;
  hits: number;
  already: number;
  soreSpots: number;
  ignored: number;
}

export interface DeploymentReply {
  kind: 'deployment';
  followUps: number;
  recorded: number;
  already: number;
  refused: number;
  changed: number;
  notes: string[];
}

/** Where the action runs, read from GitHub's own variables. */
export interface RunContext {
  repository: string;
  sha: string;
  serverUrl: string;
  workflow: string;
  runId: number;
  runNumber?: number;
}
