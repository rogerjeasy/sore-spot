/**
 * The contract between the screens and the backend. Both sides import this one map, so a
 * call and its handler cannot drift apart. Who is calling is never part of a payload: it
 * comes from the platform.
 */
import type { AnswerKind, DeploymentState, World } from './domain';
import type { TeamSettings } from './settings';
import type { BoardView, GadgetView, NumberKind, NumberRows } from './views/board';
import type { CodeHost } from './bridge/scope';
import type { BridgeDeployPairing, BridgePairing, BridgeView } from './views/bridge';
import type { CheckResult } from './views/card';
import type { ChainView } from './views/chain';
import type { PanelView } from './views/panel';
import type { PressurePanel } from './views/pressure';
import type { CameBackRows } from './views/recurrence';
import type { ProposalApproval, ProposalsView } from './views/proposals';
import type { AcceptInput, RetireInput, ReviewInput, ReviewView } from './views/review';
import type { SettingsView } from './views/settings';
import type { CheckOptions, OwnIncidentInput, SampleWorldId, StartView } from './views/start';

export interface ChangeInput {
  /** Without a work item the check is a rehearsal, and nothing is counted. */
  workItemKey?: string;
  repository?: string;
  paths: string[];
}

/** One check, shown twice: as a person sees it, and as an agent receives it. */
export interface CheckScreenResult {
  you: CheckResult;
  agent: string;
}

export interface AnswerInput {
  soreSpotId: string;
  workItemKey: string;
  kind: AnswerKind;
  line: string;
  followUpId?: string;
  /** What the card being answered showed it matched (CardView.covers.entryIds). */
  covers?: string[];
  /**
   * When several pull requests wait (CheckResult.pullRequestsWaiting), the one the answer is
   * for. The server takes it only if it is one of them.
   */
  forPullRequest?: string;
  /**
   * The head commit each waiting pull request was at when the screen showed it
   * (CheckResult.waitingHeads): the server refuses if one has moved on since.
   */
  seenHeads?: Record<string, string>;
}

export interface DeploymentInput {
  followUpId: string;
  state: DeploymentState;
}

/** What a state-changing call says back, in one calm line. */
/** An agent a follow-up may be handed to, as Jira offers it to the viewer. */
export interface AgentChoice {
  accountId: string;
  name: string;
}

export interface Done {
  message: string;
}

export interface Api {
  getStart: { payload: undefined; result: StartView };
  scanSite: { payload: undefined; result: StartView };
  loadSample: { payload: { world: SampleWorldId }; result: StartView };
  removeSample: { payload: undefined; result: StartView };
  makeOwnIncident: { payload: OwnIncidentInput; result: StartView };
  removeOwnIncident: { payload: undefined; result: StartView };
  getBoard: { payload: { world?: World }; result: BoardView };
  getHurtsMost: { payload: { limit: number; world?: World }; result: GadgetView };
  getNumberRows: {
    payload: { kind: NumberKind; world: World; followUpId?: string };
    result: NumberRows;
  };
  /** The incidents behind a follow-up's came-back count, as far as the viewer may open them. */
  getCameBackRows: { payload: { followUpId: string }; result: CameBackRows };
  getCheckOptions: { payload: undefined; result: CheckOptions };
  checkChange: { payload: ChangeInput; result: CheckScreenResult };
  giveAnswer: { payload: AnswerInput; result: Done };
  confirmAnswer: {
    payload: { answerId: string; forPullRequest?: string; seenHeads?: Record<string, string> };
    result: Done;
  };
  /** An answer confirmed at an older head of its pull request, confirmed at the current one. */
  confirmAgain: { payload: { answerId: string; seenHeads?: Record<string, string> }; result: Done };
  /** Every agent answer the panel shows on its work item, confirmed at once. */
  confirmAnswers: {
    payload: { answerIds: string[]; forPullRequest?: string; seenHeads?: Record<string, string> };
    result: Done;
  };
  getReview: { payload: { soreSpotId: string }; result: ReviewView };
  approveReview: { payload: ReviewInput; result: ReviewView };
  getPanel: { payload: { paths?: string[]; repository?: string }; result: PanelView };
  getFollowUp: { payload: { followUpId: string }; result: PressurePanel };
  recordDeployment: { payload: DeploymentInput; result: Done };
  openCleanupTask: { payload: { soreSpotId: string }; result: Done };
  acceptRisk: { payload: AcceptInput; result: Done };
  retireSoreSpot: { payload: RetireInput; result: Done };
  getAgents: { payload: { followUpId: string }; result: AgentChoice[] };
  requestDraft: { payload: { soreSpotId: string }; result: Done };
  getChain: { payload: { soreSpotId: string }; result: ChainView };
  confirmLive: { payload: { followUpId: string; how: string }; result: Done };
  decideRename: {
    payload: { soreSpotId: string; renameId: string; approve: boolean };
    result: Done;
  };
  handToAgent: { payload: { followUpId: string; agentAccountId: string }; result: Done };
  /** Assigns a ranked follow-up, as the viewer. */
  assignFollowUp: {
    payload: { followUpId: string; accountId: string; name?: string };
    result: Done;
  };
  /** Every file one merged pull request proposed, approved at once by the owner. */
  approvePullRequestFiles: {
    payload: { soreSpotId: string; pullRequest: string };
    result: Done;
  };
  /** Every proposed file waiting for the viewer, across their incidents. */
  getProposals: { payload: undefined; result: ProposalsView };
  /** The files the viewer saw, approved in one pass, each incident under its own rights. */
  approveProposals: { payload: { approvals: ProposalApproval[] }; result: Done };
  /** A repository a deployment record proposed, approved or turned down by the owner. */
  decideRepositoryPlace: {
    payload: { soreSpotId: string; entryId: string; approve: boolean };
    result: Done;
  };
  getSettings: { payload: undefined; result: SettingsView };
  saveSettings: { payload: TeamSettings; result: SettingsView };
  getBridge: { payload: undefined; result: BridgeView };
  /** Pairs one GitHub repository or Bitbucket workspace, or renews its secret. */
  pairBridge: {
    payload: { host: CodeHost; scope: string; allowCheckSecretDeploys?: boolean };
    result: BridgePairing;
  };
  /** Makes a GitHub pairing's deployment secret, or a new one: shown once. */
  issueDeploySecret: { payload: { id: string }; result: BridgeDeployPairing };
  /** Removes one pairing; "shared" removes the site-wide secret. */
  unpairBridge: { payload: { id: string }; result: BridgeView };
  /** Says whether a pairing's repository is public: then its cards say only whom to ask. */
  setBridgePublic: { payload: { id: string; publicRepository: boolean }; result: BridgeView };
}

export type ApiName = keyof Api;
export type Payload<N extends ApiName> = Api[N]['payload'];
export type Result<N extends ApiName> = Api[N]['result'];

/** Every call answers in this envelope, so a refusal a person can act on is not an error. */
export type Reply<T> = { ok: true; data: T } | { ok: false; message: string };

/**
 * What travels with every screen call: the payload, and the reader's time zone, so that
 * a date the backend puts into words is the same day the screen shows.
 */
export interface Envelope<P> {
  payload: P;
  viewerZone: string;
}
