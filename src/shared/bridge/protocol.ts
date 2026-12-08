/**
 * What the Bitbucket companion and Sore Spot say to each other. The bridge accepts four
 * requests and nothing else: a ping when an admin pairs, a check, an answer, and the files a
 * merged pull request changed. Pure types and parsing, so both apps can share them.
 */
import type { AnswerKind, CheckOutcome } from '../domain';
import { ANSWER_KINDS } from '../domain';

export interface BridgeRename {
  from: string;
  to: string;
}

/**
 * Who acted, as Bitbucket names them: Atlassian account ids are the same in every product.
 *
 * The trust boundary: the account id is said by the paired companion, inside a body signed
 * with the shared secret, and the companion reads it from Forge's own context in Bitbucket
 * (the person on the card, or the pull request's author), never from what a user typed. So
 * Sore Spot trusts it exactly as far as it trusts the holder of the secret. It does not trust
 * it further: a malformed id is dropped here, an id Jira does not know as an active person is
 * dropped on arrival, and no viewer crosses the bridge, so nothing is ever read as that person
 * and every limited sore spot takes its restricted form.
 */
interface Signed {
  accountId?: string;
}

export interface BridgeCheckRequest extends Signed {
  kind: 'check';
  repository: string;
  paths: string[];
  /** Renamed in the pull request: reported as proposals, which the owner confirms. */
  renames: BridgeRename[];
  workItemKey?: string;
}

export interface BridgeAnswerRequest extends Signed {
  kind: 'answer';
  repository: string;
  paths: string[];
  workItemKey: string;
  soreSpotId: string;
  answer: AnswerKind;
  reason: string;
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
  { kind: 'ping' } | BridgeCheckRequest | BridgeAnswerRequest | BridgeFixFilesRequest;

/** One sore spot on the pull request, in the form its audience allows. */
export interface BridgeCard {
  soreSpotId: string;
  lines: string[];
  /** An answer is asked of this change, and a person may give or change it here. */
  answerable: boolean;
  answer?: { kind: AnswerKind; line: string; unconfirmed: boolean };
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
}

/** How many sore spots the pull request reached, and how many files it proposed. */
export interface BridgeFixFilesReply {
  kind: 'fix_files';
  soreSpots: number;
  proposed: number;
}

export type BridgeReply = { kind: 'ping'; ok: true } | BridgeCheckReply | BridgeFixFilesReply;

export class BridgeRequestError extends Error {}

const MAX_PATHS = 500;
const MAX_TEXT = 500;
const MAX_KEYS = 10;
const WORK_ITEM_KEY = /^[A-Z][A-Z0-9_]{0,9}-[1-9]\d*$/;
/** Atlassian account ids: "5b10ac8d82e05b22cc7d4ef5", "557058:f58131cb-...", "qm:...". */
const ACCOUNT_ID = /^[A-Za-z0-9:_-]{1,128}$/;

const asAccountId = (value: unknown): string | undefined => {
  const id = asText(value, 128);
  return ACCOUNT_ID.test(id) ? id : undefined;
};

const asText = (value: unknown, max = MAX_TEXT): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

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

function required(value: string, what: string): string {
  if (!value) throw new BridgeRequestError(`The request names no ${what}.`);
  return value;
}

function readJson(body: string): Record<string, unknown> {
  try {
    const raw = JSON.parse(body) as unknown;
    if (raw && typeof raw === 'object') return raw as Record<string, unknown>;
  } catch {
    // Said below, in one place.
  }
  throw new BridgeRequestError('The request is not a JSON object.');
}

const toCheck = (raw: Record<string, unknown>, shared: Shared): BridgeCheckRequest => ({
  kind: 'check',
  ...shared,
  renames: asRenames(raw.renames),
  workItemKey: asText(raw.workItemKey, 64) || undefined,
});

const toAnswer = (raw: Record<string, unknown>, shared: Shared): BridgeAnswerRequest => ({
  kind: 'answer',
  ...shared,
  workItemKey: required(asText(raw.workItemKey, 64), 'work item'),
  soreSpotId: required(asText(raw.soreSpotId, 64), 'sore spot'),
  answer: asAnswer(raw.answer),
  reason: required(asText(raw.reason), 'reason'),
});

type Shared = Pick<BridgeCheckRequest, 'repository' | 'paths' | 'accountId'>;

const asKeys = (value: unknown): string[] => [
  ...new Set(
    (Array.isArray(value) ? value : [])
      .map((key) => asText(key, 64).toUpperCase())
      .filter((key) => WORK_ITEM_KEY.test(key)),
  ),
];

function asPullRequestId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1)
    throw new BridgeRequestError('The request names no pull request.');
  return value;
}

/** Only a web address is kept as a link: it is shown to people. */
const asLink = (value: unknown): string | undefined => {
  const link = asText(value);
  return link.startsWith('https://') ? link : undefined;
};

const toFixFiles = (raw: Record<string, unknown>, shared: Shared): BridgeFixFilesRequest => ({
  kind: 'fix_files',
  repository: shared.repository,
  pullRequestId: asPullRequestId(raw.pullRequestId),
  title: asText(raw.title),
  link: asLink(raw.link),
  keys: asKeys(raw.keys).slice(0, MAX_KEYS),
  paths: shared.paths,
});

const KINDS = new Set(['check', 'answer', 'fix_files']);

/** Keeps only what a request may hold, whatever it carried. */
export function parseBridgeRequest(body: string): BridgeRequest {
  const raw = readJson(body);
  if (raw.kind === 'ping') return { kind: 'ping' };
  if (typeof raw.kind !== 'string' || !KINDS.has(raw.kind))
    throw new BridgeRequestError(
      'The bridge accepts a ping, a check, an answer and the files of a merged pull request only.',
    );
  const shared: Shared = {
    repository: required(asText(raw.repository), 'repository'),
    paths: asPaths(raw.paths),
    accountId: asAccountId(raw.accountId),
  };
  if (raw.kind === 'fix_files') return toFixFiles(raw, shared);
  return raw.kind === 'check' ? toCheck(raw, shared) : toAnswer(raw, shared);
}
