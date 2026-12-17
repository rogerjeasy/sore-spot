/**
 * Change records (evidence E5). Jira Service Management mirrors each Bitbucket Pipelines
 * deployment as a "[System] Change" work item, linked to the work it deployed through the
 * "Deployments" link type. Its summary reads `Deployment 14 for "Billing: branches:master" to
 * Production`, and its description `Pipeline: Billing: branches:master Environment: Production`.
 * Here are the plain rules that read one. No platform, and nothing is guessed: a summary that
 * does not read like a deployment says nothing.
 */
import type { StatusCategory } from '../shared/domain';
import { daysDeployedBeforeDone } from './lifecycle';
import type { ChangeTiming, UnclearChange } from './changeOutcome';
import { changeOutcome, finishedSinceReopening, unclearProduction } from './changeOutcome';
import { normalizeRepository } from './paths';
import type { PlaceRepository } from './pipelineReport';

export type { ChangeOutcome, ChangeTiming, UnclearChange } from './changeOutcome';
export { changeOutcome, finishedSinceReopening, isFinished } from './changeOutcome';

export type EnvironmentKind = 'production' | 'staging' | 'test' | 'other';

export interface DeploymentChange {
  /** "14" in "Deployment 14 for ...". Missing when only the description could be read. */
  number?: number;
  /** The repository the pipeline ran in, as written: "Billing". */
  repository: string;
  /** What started the pipeline, as written: "branches:master", "pullrequests:**". */
  trigger?: string;
  /** "Billing:master", or "Billing:pullrequests:**" when no branch is named. */
  pipeline: string;
  /** The environment as written: "Test", "Production". */
  environment: string;
  environmentKind: EnvironmentKind;
}

/** A change record as Jira shows it, reduced to what the rule needs. */
export interface ChangeRecordFact {
  id: string;
  key: string;
  summary: string;
  description?: string;
  statusCategory: StatusCategory;
  /** Jira holds a resolution for it. */
  resolved: boolean;
  /** The resolution's name as Jira gives it: "Done", "Declined". Undefined when none is read. */
  resolution?: string;
  /** The status's name: "Completed", "Canceled". */
  status?: string;
  resolvedAt?: string;
  /**
   * Who created it, from Jira's `creator.accountType`: "app" for an integration (the deployments
   * integration or an app), "person" for an account a person signs in with. Undefined when Jira
   * does not say.
   */
  madeBy?: 'app' | 'person';
  /**
   * From its changelog: true when an account that is not an app changed its summary,
   * description or links after it was made; false when the history was read and none did.
   * Undefined when it was not read, or could not be: then it cannot heal on its own.
   */
  editedByPerson?: boolean;
}

export interface ReadChange extends ChangeRecordFact {
  deployment: DeploymentChange;
}

const QUOTE = `"'“”‘’`;
const QUOTED = new RegExp(
  `^deployment\\s+#?(\\d+)\\s+for\\s+[${QUOTE}]\\s*([^${QUOTE}]+?)\\s*[${QUOTE}]\\s*to\\s+(.+?)$`,
  'i',
);
const UNQUOTED = /^deployment\s+#?(\d+)\s+for\s+(\S.*?)\s+to\s+(\S.*?)$/i;
const DESCRIBED = /pipeline\s*:\s*(.+?)\s+environment\s*:\s*(.+?)$/i;

/** A name holds at least one letter or digit: quotes and punctuation alone name nothing. */
const NAMED = /[\p{L}\p{N}]/u;

const squash = (text: string): string => text.replace(/\s+/g, ' ').trim();
const trimEnd = (text: string): string => text.replace(/[\s.,;:]+$/, '').trim();

/** "Production" is production; "pre-production" and "non-production" are not. */
export function environmentKindOf(environment: string): EnvironmentKind {
  const name = environment.trim().toLowerCase();
  if (/\bpre[-_\s]?prod/.test(name)) return 'staging';
  if (/\bnon[-_\s]?prod/.test(name)) return 'other';
  if (/\bprod(uction)?\b/.test(name) || name === 'prd') return 'production';
  if (/\bstag(e|ing)\b/.test(name)) return 'staging';
  if (/\b(test|testing|qa|uat)\b/.test(name)) return 'test';
  return 'other';
}

/** "Billing: branches:master" → repository "Billing", trigger "branches:master". */
function splitPipeline(
  text: string,
): Pick<DeploymentChange, 'repository' | 'trigger' | 'pipeline'> {
  const [head = '', ...rest] = squash(text).split(':');
  const repository = head.trim();
  const trigger =
    rest
      .join(':')
      .replace(/\s*:\s*/g, ':')
      .trim() || undefined;
  const branch = trigger && /^branches:(.+)$/i.exec(trigger)?.[1];
  const ref = branch || trigger;
  return { repository, trigger, pipeline: ref ? `${repository}:${ref}` : repository };
}

function build(
  pipeline: string,
  environment: string,
  number?: number,
): DeploymentChange | undefined {
  const parts = splitPipeline(pipeline);
  const name = trimEnd(squash(environment));
  if (!NAMED.test(parts.repository) || !NAMED.test(name)) return undefined;
  return { ...parts, number, environment: name, environmentKind: environmentKindOf(name) };
}

function fromSummary(summary: string): DeploymentChange | undefined {
  const text = squash(summary);
  const match = QUOTED.exec(text) ?? UNQUOTED.exec(text);
  if (!match) return undefined;
  const [, number = '', pipeline = '', environment = ''] = match;
  return build(pipeline, environment, Number(number));
}

function fromDescription(description: string | undefined): DeploymentChange | undefined {
  const match = DESCRIBED.exec(squash(description ?? ''));
  if (!match) return undefined;
  const [, pipeline = '', environment = ''] = match;
  // The description's last field is the environment; anything after its first word is prose.
  const first = squash(environment).split(' ')[0] ?? '';
  return build(pipeline, first);
}

/**
 * What deployment a change record stands for, read from its summary, or from its description
 * when the summary was edited. Undefined when neither reads like a deployment.
 */
export function parseDeploymentChange(
  summary: string,
  description?: string,
): DeploymentChange | undefined {
  return fromSummary(summary) ?? fromDescription(description);
}

/** "Deployments" is the link type Jira Service Management uses; matched by name, any case. */
export const isDeploymentsLink = (linkTypeName: string): boolean =>
  /^\s*deployments?\s*$/i.test(linkTypeName);

export const readChange = (fact: ChangeRecordFact): ReadChange | undefined => {
  const deployment = parseDeploymentChange(fact.summary, fact.description);
  return deployment ? { ...fact, deployment } : undefined;
};

/**
 * "successful": live in production. "elsewhere": deployed, but only to Test or Staging.
 * "unclear": a change to production that cannot heal on its own (see UnclearChange).
 */
export type ChangeVerdict =
  | { state: 'successful' | 'elsewhere'; change: ReadChange }
  | { state: 'unclear'; change: ReadChange; reason: UnclearChange };

const NEARNESS: Record<EnvironmentKind, number> = { production: 3, staging: 2, test: 1, other: 0 };

const time = (change: ReadChange): number => new Date(change.resolvedAt ?? 0).getTime() || 0;

/** The nearest environment first, then the newest, then the highest deployment number. */
const nearestFirst = (a: ReadChange, b: ReadChange): number =>
  NEARNESS[b.deployment.environmentKind] - NEARNESS[a.deployment.environmentKind] ||
  time(b) - time(a) ||
  (b.deployment.number ?? 0) - (a.deployment.number ?? 0);

/**
 * What a work item's change records say. A completed change to production, made by the
 * deployments integration or an app, for a repository the sore spot's approved places name, is
 * evidence that it is live; every repository they name needs one. Repositories bind only by
 * owner and name: a change or place that gives the name alone is "unclear". So is a change an
 * account other than an app edited after it was made, or whose history was not read. Any other
 * finished change to production is "unclear": it heals nothing alone, and the owner confirms
 * the fix is live. After a reopening, only a change finished since counts at all. A
 * finished change to any other environment says only where it got to. A change that is not
 * finished, or was declined, cancelled, rejected, failed, won't do or a duplicate, says nothing:
 * it did not deploy. `bySoreSpot`: the places of each sore spot the follow-up follows up;
 * `timing`: when the follow-up was done and reopened, which a covering change must respect.
 */
export function changeVerdict(
  changes: readonly ReadChange[],
  bySoreSpot: readonly (readonly PlaceRepository[])[] = [],
  timing: ChangeTiming = {},
): ChangeVerdict | undefined {
  const deployed = changes.filter((change) => {
    const outcome = changeOutcome(change);
    return (
      (outcome === 'completed' || outcome === 'unknown') &&
      finishedSinceReopening(change, timing.reopenedAt)
    );
  });
  const [nearest] = [...deployed].sort(nearestFirst);
  if (!nearest) return undefined;
  if (nearest.deployment.environmentKind !== 'production')
    return { state: 'elsewhere', change: nearest };
  const production = deployed.filter((each) => each.deployment.environmentKind === 'production');
  const reason = unclearProduction(nearest, bySoreSpot, production, timing);
  return reason
    ? { state: 'unclear', change: nearest, reason }
    : { state: 'successful', change: nearest };
}

/** A change record's id, kept with the evidence so that a new record is told from an old one. */
export const changeSeq = (change: Pick<ChangeRecordFact, 'id'>): number | undefined =>
  /^\d{1,15}$/.test(change.id) ? Number(change.id) : undefined;

/** The latest evidence a follow-up already has, as far as precedence needs it. */
export interface HeldEvidence {
  kind: string;
  state: string;
  deploymentSeq?: number;
  at?: string;
}

/**
 * Evidence E5 as it is recorded: "successful" and "elsewhere" as the verdict says, or "unclear"
 * for a change to production that cannot show it shipped the finished work. `at` is the date
 * the deployment happened, so the lifecycle rule's "long before Done" applies to it.
 */
export interface ChangeEvidence {
  state: 'successful' | 'elsewhere' | 'unclear';
  at: string;
  /** Unclear because Jira gives the change record no date. */
  undated?: boolean;
  /** Unclear because it reached production this many days before Done. */
  daysBeforeDone?: number;
  /** Unclear for what the record is: its outcome, its maker, or its repository. */
  reason?: UnclearChange;
}

/** When the change was resolved, never later than now; undefined when Jira gives no date. */
function resolvedBy(change: ReadChange, now: number): string | undefined {
  const resolved = Date.parse(change.resolvedAt ?? '');
  return Number.isNaN(resolved) ? undefined : new Date(Math.min(resolved, now)).toISOString();
}

/** The evidence on record is dated at or after `at`: a row dated `at` would not be current. */
const isNewerThan = (held: HeldEvidence | undefined, at: string): boolean =>
  Date.parse(held?.at ?? '') >= Date.parse(at);

/** Now, and strictly after the evidence on record, so a new reading is always the current one. */
function currentAt(held: HeldEvidence | undefined, now: number): string {
  const heldAt = Date.parse(held?.at ?? '');
  return new Date(Number.isNaN(heldAt) ? now : Math.max(now, heldAt + 1)).toISOString();
}

/** A change that cannot heal on its own: dated like one elsewhere, with its reason kept. */
const unclearEvidence = (
  reason: UnclearChange,
  at: string | undefined,
  held: HeldEvidence | undefined,
  today: string,
): ChangeEvidence => ({
  state: 'unclear',
  at: at && !isNewerThan(held, at) ? at : today,
  reason,
  ...(at === undefined ? { undated: true } : {}),
});

/**
 * Dates a verdict for the record. A change record is dated by its resolution, never by when it
 * was read: a scaffolding change that reached production 200 days before Done heals nothing on
 * its own (core/lifecycle.ts). One with no date is "unclear", like a deployment Jira's search
 * cannot date. Evidence is current by date, so a change dated at or before the reading on
 * record would hide behind it: then it is dated now (just after that reading), and for a change
 * to production the long-before-Done rule is applied here first. A person's confirmation given
 * after the change stays.
 */
export function datedChangeEvidence(
  verdict: ChangeVerdict,
  held: HeldEvidence | undefined,
  doneAt: string | undefined,
  now: number = Date.now(),
): ChangeEvidence | undefined {
  const today = currentAt(held, now);
  const at = resolvedBy(verdict.change, now);
  if (verdict.state === 'elsewhere')
    return { state: 'elsewhere', at: at && !isNewerThan(held, at) ? at : today };
  if (verdict.state === 'unclear') return unclearEvidence(verdict.reason, at, held, today);
  if (at === undefined) return { state: 'unclear', at: today, undated: true };
  if (!isNewerThan(held, at)) return { state: 'successful', at };
  if (held?.kind === 'E4') return undefined;
  const daysBeforeDone = daysDeployedBeforeDone(at, doneAt);
  return daysBeforeDone === undefined
    ? { state: 'successful', at: today }
    : { state: 'unclear', at: today, daysBeforeDone };
}

/**
 * Should this verdict be recorded as evidence E5? Records that a pipeline or a person wrote
 * come first: Jira's deployment search (E1), the Teamwork Graph (E2), the test pipeline (E3)
 * and a pipeline's report through the bridge (E6) are never overwritten, so a rollback they
 * saw stays a rollback. An owner's confirmation (E4) is the last resort, and gives way only to
 * a change record that reached production. A change record replaces its own earlier reading
 * only when it says something new.
 */
export function recordsChangeEvidence(
  held: HeldEvidence | undefined,
  verdict: { state: ChangeEvidence['state']; change: ReadChange } | undefined,
): boolean {
  if (!verdict) return false;
  if (!held || held.kind === 'history') return true;
  if (held.kind === 'E4') return verdict.state === 'successful';
  if (held.kind !== 'E5') return false;
  return held.state !== verdict.state || held.deploymentSeq !== changeSeq(verdict.change);
}

export interface RepositoryPlace {
  /** As the pipeline names it: "Billing". */
  repository: string;
  /** "Deployment 14 of Billing:master, ITO-181" */
  reason: string;
}

const deploymentName = (change: ReadChange): string =>
  change.deployment.number === undefined
    ? `A deployment of ${change.deployment.pipeline}`
    : `Deployment ${change.deployment.number} of ${change.deployment.pipeline}`;

/**
 * The repositories a work item's change records name, one place each, never a file. The reason
 * names the deployment nearest production, so the owner sees the strongest record first.
 */
export function repositoryPlaces(changes: readonly ReadChange[]): RepositoryPlace[] {
  const places = new Map<string, RepositoryPlace>();
  for (const change of [...changes].sort(nearestFirst)) {
    const key = normalizeRepository(change.deployment.repository) ?? '';
    if (places.has(key)) continue;
    places.set(key, {
      repository: change.deployment.repository,
      reason: `${deploymentName(change)}, ${change.key}`,
    });
  }
  return [...places.values()];
}
