/**
 * What the Bitbucket companion and Sore Spot say to each other. The bridge accepts three
 * requests and nothing else: a ping when an admin pairs, a check, and an answer.
 * Pure types and parsing, so both apps can share them.
 */
import type { AnswerKind, CheckOutcome } from '../domain';
import { ANSWER_KINDS } from '../domain';

export interface BridgeRename {
  from: string;
  to: string;
}

/** Who acted, as Bitbucket names them: Atlassian account ids are the same in every product. */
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

export type BridgeRequest = { kind: 'ping' } | BridgeCheckRequest | BridgeAnswerRequest;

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

export type BridgeReply = { kind: 'ping'; ok: true } | BridgeCheckReply;

export class BridgeRequestError extends Error {}

const MAX_PATHS = 500;
const MAX_TEXT = 500;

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

/** Keeps only what a request may hold, whatever it carried. */
export function parseBridgeRequest(body: string): BridgeRequest {
  const raw = readJson(body);
  if (raw.kind === 'ping') return { kind: 'ping' };
  if (raw.kind !== 'check' && raw.kind !== 'answer')
    throw new BridgeRequestError('The bridge accepts a ping, a check and an answer only.');
  const shared: Shared = {
    repository: required(asText(raw.repository), 'repository'),
    paths: asPaths(raw.paths),
    accountId: asText(raw.accountId, 128) || undefined,
  };
  return raw.kind === 'check' ? toCheck(raw, shared) : toAnswer(raw, shared);
}
