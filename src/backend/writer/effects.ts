/**
 * The Jira writer (architecture, section 4.6). Every change Sore Spot makes in Jira
 * because of a fact in the ledger goes through here: requested once, run from the queue,
 * and recorded when done. Each run first takes the effect's one claim, so two runs never
 * write the same change. An effect that fails is retried by the sweep, a few times at most.
 */
import type { DeploymentRecord } from '../jira/deployments';
import { submitDeployment } from '../jira/deployments';
import type { LinkRequest } from '../jira/writes';
import { addCommentOnce } from '../jira/comments';
import { linkBlockedBy, notifyAboutIssue, unlinkBlockedBy } from '../jira/writes';
import { enqueue } from '../jobs/queue';
import {
  claimEffect,
  findEffect,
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

type Runner<K extends Effect['kind']> = (
  effect: Extract<Effect, { kind: K }>,
  effectId: string,
) => Promise<unknown>;

const RUNNERS: { [K in Effect['kind']]: Runner<K> } = {
  // Written once, even when a run wrote it and stopped before it was marked done.
  comment: (effect, effectId) =>
    addCommentOnce(effectId, effect.issueId, effect.lines, effect.mention),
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

function run(effect: Effect, effectId: string): Promise<unknown> {
  const runner = RUNNERS[effect.kind] as Runner<typeof effect.kind>;
  return runner(effect, effectId);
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
    await run(row.detail as Effect, effectId);
    await markEffectDone(effectId);
  } catch (error) {
    await markEffectFailed(effectId, describe(error));
    console.warn(`effect ${row.kind} failed (try ${row.attempts + 1}): ${effectId}`);
  }
}
