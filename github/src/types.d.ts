/**
 * The shapes the action reads and sends. Only what it uses: GitHub's payloads say much more.
 * The bridge's own shapes live in src/shared/bridge; the tests hold the two together.
 */
export interface PullRequest {
  number: number;
  title?: string;
  html_url?: string;
  merged?: boolean;
  /** When it was merged; null while it is open. */
  merged_at?: string | null;
  /** How many files the pull request changes, as the event says: GitHub lists at most 3,000. */
  changed_files?: number;
  head?: { ref?: string; sha?: string };
  /**
   * The author. Sent with a check only to count distinct people: Sore Spot keeps a hash. A
   * known agent's account, or a bot it does not know, says whether an agent made it.
   */
  user?: { login?: string; type?: string };
  /** The label "agent" says a coding agent made it. */
  labels?: Array<{ name?: string } | null>;
  /** How many commits it has, as the event says: GitHub lists at most 250. */
  commits?: number;
}

/** A person or bot's name and address, as a commit records them. */
export interface Signature {
  name?: string;
  email?: string;
}

/** One commit of a pull request, as GitHub lists them: who wrote it, who pushed it. */
export interface PullCommit {
  commit?: { message?: string; author?: Signature | null; committer?: Signature | null };
  /** The GitHub accounts behind the signatures, when GitHub can tell. */
  author?: { login?: string; type?: string } | null;
  committer?: { login?: string; type?: string } | null;
}

export interface GitHubEvent {
  action?: string;
  pull_request?: PullRequest;
  head_commit?: { id?: string; message?: string } | null;
  commits?: Array<{ id?: string; message?: string }>;
  workflow_run?: { head_branch?: string; head_sha?: string; display_title?: string };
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
