/** Ledger rows (what happened, append only) and the supporting records. */
import type {
  ActorKind,
  AnswerKind,
  EvidenceKind,
  EvidenceState,
  SoreSpotState,
  Surface,
  World,
} from '../../../shared/domain';

export type TransitionCause = 'formation' | 'scan' | 'review' | 'lifecycle' | 'rollback' | 'sample';

export interface TransitionRow {
  id: string;
  soreSpotId: string;
  seq: number;
  state: SoreSpotState;
  cause: TransitionCause;
  evidence: unknown;
  at: string;
}

export interface DecisionRow {
  id: string;
  soreSpotId?: string;
  kind: string;
  byAccountId?: string;
  byName?: string;
  reason?: string;
  detail?: unknown;
  world: World;
  at: string;
}

export interface TouchRow {
  id: string;
  soreSpotId: string;
  changeKey: string;
  workItemId?: string;
  workItemKey?: string;
  workItemTitle?: string;
  actorKind: ActorKind;
  actorHash: string;
  surface: Surface;
  entryId?: string;
  place: string;
  world: World;
  at: string;
}

export interface AnswerRow {
  id: string;
  soreSpotId: string;
  changeKey: string;
  workItemId?: string;
  workItemKey?: string;
  kind: AnswerKind;
  line: string;
  byAccountId?: string;
  byName?: string;
  actorKind: ActorKind;
  neededConfirmation: boolean;
  followUpId?: string;
  surface: Surface;
  world: World;
  at: string;
  /**
   * The footprint entries the change had matched on this sore spot when the answer was given,
   * sorted. The answer stands only while what the change matches stays within them. Absent on
   * an answer from before they were kept: it stands only where no sore file is matched.
   */
  places?: string[];
  /**
   * The pull request it was given for, "owner/name#12": one whose check was waiting when it
   * was given or confirmed. Another pull request of the same work item is asked again. Absent:
   * given with no pull request waiting, it is bound to the first pull request checked after it.
   */
  pullRequest?: string;
  /** The pull request's head commit when the answer was given for it, or first checked. */
  headSha?: string;
}

export interface ConfirmationRow {
  id: string;
  answerId: string;
  byAccountId?: string;
  byName?: string;
  at: string;
  /** The head commit of the pull request it was confirmed for, when one waited. */
  headSha?: string;
}

export interface WaitingEntryRow {
  id: string;
  workItemId: string;
  workItemKey: string;
  workItemTitle: string;
  followUpId: string;
  soreSpotId: string;
  kind: 'added' | 'released';
  ref: string;
  line?: string;
  world: World;
  at: string;
}

export interface EffectRow {
  id: string;
  kind: string;
  dedupeKey: string;
  issueId?: string;
  detail?: unknown;
  status: 'pending' | 'running' | 'done' | 'failed';
  attempts: number;
  lastError?: string;
  createdAt: string;
  /** When the run now holding it took its claim. */
  claimedAt?: string;
  doneAt?: string;
}

export interface EvidenceRow {
  id: string;
  workItemId: string;
  kind: EvidenceKind;
  state: EvidenceState;
  readHow: string;
  byAccountId?: string;
  byName?: string;
  deploymentSeq?: number;
  world: World;
  at: string;
}

export interface CreatedRecordRow {
  id: string;
  origin: 'sample' | 'form';
  batchId: string;
  kind: 'issue' | 'project' | 'link' | 'component';
  recordId: string;
  recordKey?: string;
  title?: string;
  createdAt: string;
}

export interface ScanRunRow {
  id: string;
  status: 'running' | 'done' | 'failed';
  incidentsFound: number;
  withUnfinished: number;
  oldestUnfinishedAt?: string;
  capped: boolean;
  requestedBy?: string;
  startedAt: string;
  finishedAt?: string;
}
