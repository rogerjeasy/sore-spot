/**
 * What a code host's companion (the Bitbucket app, or the GitHub Action) and Sore Spot say to
 * each other. The bridge accepts these requests and nothing else: a ping when an admin pairs, a
 * check, an answer, the files a merged pull request changed, the keys and files past commits
 * named and changed, the past commits that hit those files, and a deployment a pipeline finished. Pure types and parsing, so every companion can share them.
 */
import { normalizeRepository } from '../../core/paths';
import type { AnswerKind, CheckOutcome } from '../domain';
import { ANSWER_KINDS } from '../domain';
import type {
  BridgeBackfillKeysReply,
  BridgeBackfillKeysRequest,
  BridgeBackfillReply,
  BridgeBackfillRequest,
} from './backfill';
import { toBackfill, toBackfillKeys } from './backfill';
import type { BridgeBackfillHitsReply, BridgeBackfillHitsRequest } from './historyHits';
import { toBackfillHits } from './historyHits';
import type { BridgeDeploymentReply, BridgeDeploymentRequest } from './deployment';
import { toDeployment } from './deployment';
import { MAX_PATHS } from './batches';
import type { OnPullRequest } from './pullRequestFields';
import { byAgentOf, onPullRequest } from './pullRequestFields';
import { asCount, asKeys, asLink, asText, BridgeRequestError, MAX_KEYS, required } from './read';

export type {
  BackfillItem,
  BridgeBackfillKeysReply,
  BridgeBackfillKeysRequest,
  BridgeBackfillReply,
  BridgeBackfillRequest,
} from './backfill';
export type { BridgeDeploymentReply, BridgeDeploymentRequest } from './deployment';
export type {
  BridgeBackfillHitsReply,
  BridgeBackfillHitsRequest,
  HistoryChange,
} from './historyHits';
export { BridgeRequestError } from './read';

export interface BridgeRename {
  from: string;
  to: string;
}

/**
 * Who acted, as Bitbucket names them: Atlassian account ids are the same in every product.
 *
 * The trust boundary: the account id is said by the paired companion, inside a body signed
 * with its pairing's secret, and the companion reads it from Forge's own context in Bitbucket
 * (the person on the card, or the pull request's author), never from what a user typed. Sore
 * Spot does not take it on that word alone: a malformed id is dropped here, an id Jira does not
 * confirm as an active person is dropped on arrival (and so is any id when Jira cannot be
 * asked), and an answer is refused unless Jira says that person can see the work item. No
 * viewer crosses the bridge, so nothing is ever read as that person and every limited sore
 * spot takes its restricted form.
 */
interface Signed {
  accountId?: string;
}

export interface BridgeCheckRequest extends Signed, OnPullRequest {
  kind: 'check';
  repository: string;
  paths: string[];
  /** Renamed in the pull request: reported as proposals, which the owner confirms. */
  renames: BridgeRename[];
  workItemKey?: string;
  /**
   * The pull request was made by a coding agent: a Co-authored-by trailer naming one on any of
   * its commits, or the label "agent". Then the check is an agent's, and "hands off" holds.
   * "unknown": its commits could not be read, so it is held as an agent's at "hands off".
   */
  byAgent?: true | 'unknown';
  /**
   * How many requests the check was sent in. Only a check sent whole (1) may stop a pull
   * request being the one an answer binds to: one passing batch never stands for the rest.
   */
  batches?: number;
  /**
   * Which of `batches` this request is, from 1: the waiting note is cleared only when the final
   * batch of a head commit passes and every batch of that head passed.
   */
  batch?: number;
}

export interface BridgeAnswerRequest extends Signed, OnPullRequest {
  kind: 'answer';
  repository: string;
  paths: string[];
  workItemKey: string;
  soreSpotId: string;
  answer: AnswerKind;
  reason: string;
  /** What the card being answered showed it matched (BridgeCard.covers). */
  covers?: string[];
  /**
   * Who made the pull request, as the merge check sends it (BridgeCheckRequest.byAgent): the
   * reply after the answer is the merge check's own, so the card never shows a pass it refuses.
   */
  byAgent?: true | 'unknown';
}

/**
 * A merged pull request that names an incident, or the work item that fixed it: the files it
 * changed. They arrive as proposed places, for the incident's owner to approve.
 */
export interface BridgeFixFilesRequest {
  kind: 'fix_files';
  repository: string;
  pullRequestId: number;
  title: string;
  link?: string;
  /** The Jira work item keys named in the title or the source branch. */
  keys: string[];
  /** What the pull request left in place: the new path of a rename, never a deleted file. */
  paths: string[];
}

export type BridgeRequest =
  | { kind: 'ping' }
  | BridgeCheckRequest
  | BridgeAnswerRequest
  | BridgeFixFilesRequest
  | BridgeBackfillRequest
  | BridgeBackfillKeysRequest
  | BridgeBackfillHitsRequest
  | BridgeDeploymentRequest;

/** One sore spot on the pull request, in the form its audience allows. */
export interface BridgeCard {
  soreSpotId: string;
  lines: string[];
  /** An answer is asked of this change, and a person may give or change it here. */
  answerable: boolean;
  /** The change is this sore spot's own follow-up: "the follow-up's fix" is one of its answers. */
  cure?: boolean;
  /** What the card matched, as opaque ids: an answer sends them back (BridgeAnswerRequest). */
  covers?: string[];
  /** confirmedOn: when (day and UTC time) a person confirmed an agent's answer in Jira. Never their name: a pull request may be public. */
  answer?: { kind: AnswerKind; line: string; unconfirmed: boolean; confirmedOn?: string };
}

export interface BridgeCheckReply {
  kind: 'check';
  outcome: CheckOutcome;
  /** The merge check passes: nothing is asked, or what is asked is answered. */
  passes: boolean;
  /** One line for the merge check's message. */
  summary: string;
  cards: BridgeCard[];
  workItemKey?: string;
  /** The work item in Jira, where its Sore Spot panel takes the answer. */
  workItemLink?: string;
}

/** How many sore spots the pull request reached, and how many files it proposed. */
export interface BridgeFixFilesReply {
  kind: 'fix_files';
  soreSpots: number;
  proposed: number;
}

export type BridgeReply =
  | { kind: 'ping'; ok: true }
  | BridgeCheckReply
  | BridgeFixFilesReply
  | BridgeBackfillReply
  | BridgeBackfillKeysReply
  | BridgeBackfillHitsReply
  | BridgeDeploymentReply;

/** Atlassian account ids: "5b10ac8d82e05b22cc7d4ef5", "557058:f58131cb-...", "qm:...". */
const ACCOUNT_ID = /^[A-Za-z0-9:_-]{1,128}$/;

const asAccountId = (value: unknown): string | undefined => {
  const id = asText(value, 128);
  return ACCOUNT_ID.test(id) ? id : undefined;
};

const asPaths = (value: unknown): string[] =>
  Array.isArray(value)
    ? value
        .map((path) => asText(path))
        .filter(Boolean)
        .slice(0, MAX_PATHS)
    : [];

const asRenames = (value: unknown): BridgeRename[] =>
  (Array.isArray(value) ? value : [])
    .map((item) => ({ from: asText(item?.from), to: asText(item?.to) }))
    .filter((rename) => rename.from && rename.to && rename.from !== rename.to)
    .slice(0, MAX_PATHS);

function asAnswer(value: unknown): AnswerKind {
  const kind = ANSWER_KINDS.find((candidate) => candidate === value);
  if (!kind)
    throw new BridgeRequestError('Answer with one of: not affected, plan changed, waiting.');
  return kind;
}

const asRepository = (value: unknown): string => normalizeRepository(asText(value)) ?? '';

function readJson(body: string): Record<string, unknown> {
  try {
    const raw = JSON.parse(body) as unknown;
    if (raw && typeof raw === 'object') return raw as Record<string, unknown>;
  } catch {
    // Said below, in one place.
  }
  throw new BridgeRequestError('The request is not a JSON object.');
}

/**
 * A check reads every path it is sent, or none: more than MAX_PATHS is refused, never cut, so
 * a sore spot past the cut cannot pass unseen. A companion sends a large change in batches.
 */
function requireWhole(raw: Record<string, unknown>): void {
  const over = (value: unknown) => Array.isArray(value) && value.length > MAX_PATHS;
  if (over(raw.paths) || over(raw.renames))
    throw new BridgeRequestError(
      `A check takes at most ${MAX_PATHS} paths and ${MAX_PATHS} renames: send a larger change in batches.`,
    );
}

const toCheck = (raw: Record<string, unknown>, shared: Shared): BridgeCheckRequest => ({
  kind: 'check',
  ...shared,
  renames: asRenames(raw.renames),
  workItemKey: asText(raw.workItemKey, 64) || undefined,
  ...onPullRequest(raw),
  ...byAgentOf(raw.byAgent),
  ...(asCount(raw.batches) ? { batches: asCount(raw.batches) } : {}),
  ...batchOf(raw),
});

/** The batch's place, from 1, only when it is one of `batches`. */
function batchOf(raw: Record<string, unknown>): { batch?: number } {
  const batch = asCount(raw.batch);
  const batches = asCount(raw.batches);
  return batch && batches && batch <= batches ? { batch } : {};
}

const toAnswer = (raw: Record<string, unknown>, shared: Shared): BridgeAnswerRequest => ({
  kind: 'answer',
  ...shared,
  workItemKey: required(asText(raw.workItemKey, 64), 'work item'),
  soreSpotId: required(asText(raw.soreSpotId, 64), 'sore spot'),
  answer: asAnswer(raw.answer),
  reason: required(asText(raw.reason), 'reason'),
  covers: Array.isArray(raw.covers) ? asPaths(raw.covers).map((id) => id.slice(0, 64)) : undefined,
  ...onPullRequest(raw),
  ...byAgentOf(raw.byAgent),
});

type Shared = Pick<BridgeCheckRequest, 'repository' | 'paths' | 'accountId'>;

function asPullRequestId(value: unknown): number {
  const id = asCount(value);
  if (!id) throw new BridgeRequestError('The request names no pull request.');
  return id;
}

const toFixFiles = (raw: Record<string, unknown>, shared: Shared): BridgeFixFilesRequest => ({
  kind: 'fix_files',
  repository: shared.repository,
  pullRequestId: asPullRequestId(raw.pullRequestId),
  title: asText(raw.title),
  link: asLink(raw.link),
  keys: asKeys(raw.keys).slice(0, MAX_KEYS),
  paths: shared.paths,
});

const KINDS = new Set([
  'check',
  'answer',
  'fix_files',
  'backfill',
  'backfill_keys',
  'backfill_hits',
  'deployment',
]);

/** Keeps only what a request may hold, whatever it carried. */
export function parseBridgeRequest(body: string): BridgeRequest {
  const raw = readJson(body);
  if (raw.kind === 'ping') return { kind: 'ping' };
  if (typeof raw.kind !== 'string' || !KINDS.has(raw.kind))
    throw new BridgeRequestError(
      'The bridge accepts a ping, a check, an answer, a merged pull request’s files, past commits’ files and a deployment only.',
    );
  const shared: Shared = {
    // One canonical spelling, owner/name in lower case, so every check and every reader after
    // this one sees the same repository: "https://github.com/Acme/api.git" is acme/api.
    repository: required(asRepository(raw.repository), 'repository'),
    paths: asPaths(raw.paths),
    accountId: asAccountId(raw.accountId),
  };
  if (raw.kind === 'check' || raw.kind === 'answer') requireWhole(raw);
  if (raw.kind === 'fix_files') return toFixFiles(raw, shared);
  if (raw.kind === 'deployment') return toDeployment(raw, shared.repository);
  if (raw.kind === 'backfill') return toBackfill(raw, shared.repository);
  if (raw.kind === 'backfill_keys') return toBackfillKeys(raw, shared.repository);
  if (raw.kind === 'backfill_hits') return toBackfillHits(raw, shared.repository);
  return raw.kind === 'check' ? toCheck(raw, shared) : toAnswer(raw, shared);
}
