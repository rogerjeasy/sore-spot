/**
 * A deployment, said by a pipeline through the bridge: which work items it shipped, to which
 * environment, by which run. Sore Spot writes it into Jira's deployment records, labelled as
 * that pipeline's report, and the ordinary healing rule decides. No person stands behind it,
 * so it carries no account.
 */
import type { DeploymentState } from '../domain';
import {
  asCount,
  asKeys,
  asLink,
  asRecord,
  asText,
  BridgeRequestError,
  MAX_KEYS,
  required,
} from './read';

/** Jira's own environment types. Only a deployment to production can heal. */
const ENVIRONMENT_TYPES = ['production', 'staging', 'testing', 'development', 'unmapped'] as const;
export type EnvironmentType = (typeof ENVIRONMENT_TYPES)[number];

export interface BridgeDeploymentRequest {
  kind: 'deployment';
  repository: string;
  /** The Jira work item keys the deployment shipped. */
  keys: string[];
  state: DeploymentState;
  environment: { name: string; type: EnvironmentType };
  pipeline: {
    /** Who ran it, as the sender names itself: "GitHub Actions". */
    provider: string;
    /** The workflow or pipeline: "Deploy". */
    name: string;
    /** One number per run, the same when the run is retried: a run is recorded once. */
    runId: number;
    /** The number people see: "run 42". */
    runNumber?: number;
    link?: string;
  };
  /**
   * For a rollback: the run whose deployment it takes back. Only a deployment this pipeline
   * reported, from this repository, can be rolled back by it. Left out, as for a revert the
   * GitHub Action found, it is this repository's latest report for each follow-up, looked up
   * by Sore Spot.
   */
  rollbackOf?: number;
  commit?: string;
}

/** Counts only: a pipeline's log may be public, so it says nothing of any incident. */
export interface BridgeDeploymentReply {
  kind: 'deployment';
  /** How many of the named work items are follow-ups of a sore spot. */
  followUps: number;
  recorded: number;
  /** Already recorded from this run: nothing was written twice. */
  already: number;
  /** Follow-ups whose report was refused: each is said in the notes. */
  refused: number;
  /** Sore spots that healed, or opened again after a rollback, because of it. */
  changed: number;
  /** Why something was not recorded, one plain line each. */
  notes: string[];
}

function asState(value: unknown): DeploymentState {
  if (value === 'successful' || value === 'rolled_back') return value;
  throw new BridgeRequestError('A deployment is either successful or rolled_back.');
}

const asEnvironmentType = (value: unknown): EnvironmentType =>
  ENVIRONMENT_TYPES.find((type) => type === value) ?? 'unmapped';

const asCommit = (value: unknown): string | undefined => {
  const sha = asText(value, 64).toLowerCase();
  return /^[0-9a-f]{7,64}$/.test(sha) ? sha : undefined;
};

function asPipeline(value: unknown): BridgeDeploymentRequest['pipeline'] {
  const pipeline = asRecord(value);
  const runId = asCount(pipeline.runId);
  if (!runId) throw new BridgeRequestError('The request names no pipeline run.');
  return {
    provider: asText(pipeline.provider, 40) || 'A pipeline',
    name: required(asText(pipeline.name, 100), 'pipeline'),
    runId,
    runNumber: asCount(pipeline.runNumber),
    link: asLink(pipeline.link),
  };
}

export function toDeployment(
  raw: Record<string, unknown>,
  repository: string,
): BridgeDeploymentRequest {
  const keys = asKeys(raw.keys).slice(0, MAX_KEYS);
  if (keys.length === 0) throw new BridgeRequestError('The request names no work item.');
  const environment = asRecord(raw.environment);
  const state = asState(raw.state);
  const rollbackOf = asCount(raw.rollbackOf);
  return {
    kind: 'deployment',
    repository,
    keys,
    state,
    environment: {
      name: required(asText(environment.name, 64), 'environment'),
      type: asEnvironmentType(environment.type),
    },
    pipeline: asPipeline(raw.pipeline),
    rollbackOf: state === 'rolled_back' ? rollbackOf : undefined,
    commit: asCommit(raw.commit),
  };
}
