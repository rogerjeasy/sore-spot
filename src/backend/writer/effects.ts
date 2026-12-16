/**
 * The Jira writer (architecture, section 4.6). Every change Sore Spot makes in Jira
 * because of a fact in the ledger goes through here: requested once, run from the queue,
 * and recorded when done. Each run first takes the effect's one claim, so two runs never
 * write the same change. An effect that fails is retried by the sweep, a few times at most.
 */
import type { DeploymentRecord } from '../jira/deployments';
import { submitDeployment } from '../jira/deployments';
import type { LinkRequest } from '../jira/writes';
import { addComment, linkBlockedBy, notifyAboutIssue, unlinkBlockedBy } from '../jira/writes';
import { enqueue } from '../jobs/queue';
import {
  claimEffect,
  findEffect,
  listPendingEffects,
  markEffectDone,
  markEffectFailed,
  requestEffect,
} from '../store/ledger/effects';

export type Effect =
  /** `mention`: an account the comment addresses, such as the agent the work is assigned to. */
  | { kind: 'comment'; issueId: string; lines: string[]; mention?: string }
  | ({ kind: 'link_waiting' } & LinkRequest)
  | ({ kind: 'unlink_waiting' } & LinkRequest)
  | { kind: 'deployment'; record: DeploymentRecord }
  | { kind: 'notify'; issueId: string; subject: string; lines: string[] };

type Runner<K extends Effect['kind']> = (effect: Extract<Effect, { kind: K }>) => Promise<unknown>;

const RUNNERS: { [K in Effect['kind']]: Runner<K> } = {
  comment: (effect) => addComment(effect.issueId, effect.lines, effect.mention),
  link_waiting: (effect) => linkBlockedBy(effect),
  unlink_waiting: (effect) => unlinkBlockedBy(effect),
  deployment: (effect) => submitDeployment(effect.record),
  notify: (effect) => notifyAboutIssue(effect.issueId, effect.subject, effect.lines),
};

const issueOf = (effect: Effect): string => {
  if (effect.kind === 'deployment') return effect.record.issueId;
  return effect.kind === 'comment' || effect.kind === 'notify' ? effect.issueId : effect.blockedId;
};

/**
 * Asks for a change in Jira. `cause` names the fact behind it, so the same cause never
 * produces the same change twice, however often its job runs.
 */
export async function requestChange(effect: Effect, cause: string): Promise<void> {
  const effectId = await requestEffect({
    kind: effect.kind,
    dedupeKey: `${effect.kind}:${issueOf(effect)}:${cause}`,
    issueId: issueOf(effect),
    detail: effect,
  });
  if (effectId) await enqueue({ type: 'effect', effectId });
}

function run(effect: Effect): Promise<unknown> {
  const runner = RUNNERS[effect.kind] as Runner<typeof effect.kind>;
  return runner(effect);
}

const describe = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Runs one requested effect, if this run can claim it. A finished, failed or claimed effect
 * is left alone, so a queued job and the sweep never both write it.
 */
export async function runEffect(effectId: string): Promise<void> {
  const row = await findEffect(effectId);
  if (!row || row.status === 'done' || row.status === 'failed') return;
  if (!(await claimEffect(effectId))) return;
  try {
    await run(row.detail as Effect);
    await markEffectDone(effectId);
  } catch (error) {
    await markEffectFailed(effectId, describe(error));
    console.warn(`effect ${row.kind} failed (try ${row.attempts + 1}): ${effectId}`);
  }
}

/** The sweep's repair: every pending effect is tried again. */
export async function retryPendingEffects(): Promise<number> {
  const pending = await listPendingEffects();
  for (const effect of pending) await runEffect(effect.id);
  return pending.length;
}
