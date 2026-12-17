/**
 * The Jira writer (architecture, section 4.6). Every change Sore Spot makes in Jira
 * because of a fact in the ledger goes through here: requested once, run from the queue,
 * and recorded when done. Each run first takes the effect's one claim, so two runs never
 * write the same change. An effect that fails is tried again from the queue after a delay, and
 * by the sweep, a few times at most.
 */
import type { DeploymentRecord } from '../jira/deployments';
import { submitDeployment } from '../jira/deployments';
import type { LinkRequest } from '../jira/writes';
import { addCommentOnce } from '../jira/comments';
import { linkBlockedBy, notifyAboutIssue, unlinkBlockedBy } from '../jira/writes';
import { DAY_MS } from '../../shared/domain';
import { isEmailOff } from '../../shared/jiraErrorWords';
import { enqueue } from '../jobs/queue';
import { readSnapshot, writeSnapshot } from '../store/support/settings';
import {
  claimEffect,
  findEffect,
  giveUpEffect,
  markEffectDone,
  markEffectFailed,
  MAX_EFFECT_ATTEMPTS,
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

/** The queue holds a job back for at most fifteen minutes. */
const MAX_DELAY_SECONDS = 900;

/** One minute after the first failure, then four, then the queue's longest wait. */
export const retryDelay = (tries: number): number =>
  Math.min(MAX_DELAY_SECONDS, 60 * 4 ** Math.max(0, tries - 1));

/** Kept when Jira says the site's outgoing email is off: digest emails stop for a while. */
export const EMAIL_OFF_SNAPSHOT = 'email-off';
/** A little under a week, so the next weekly digest asks Jira once more. */
const EMAIL_OFF_PAUSE_MS = 6 * DAY_MS;

async function emailKnownOff(now = Date.now()): Promise<string | undefined> {
  const seen = await readSnapshot<{ at?: string; error?: string }>(EMAIL_OFF_SNAPSHOT);
  if (!seen?.at || now - new Date(seen.at).getTime() >= EMAIL_OFF_PAUSE_MS) return undefined;
  return seen.error ?? 'Outgoing emails disabled.';
}

/**
 * Runs one requested effect, if this run can claim it. A finished, failed or claimed effect
 * is left alone, so a queued job and the sweep never both write it.
 */
export async function runEffect(effectId: string): Promise<void> {
  const row = await findEffect(effectId);
  if (!row || row.status === 'done' || row.status === 'failed') return;
  if (!(await claimEffect(effectId))) return;
  // Asking again will not turn the site's email on: the digest waits, and says so once.
  const emailOff = row.kind === 'notify' ? await emailKnownOff() : undefined;
  if (emailOff) {
    await giveUpEffect(effectId, emailOff, false);
    return;
  }
  try {
    await run(row.detail as Effect, effectId);
    await markEffectDone(effectId);
  } catch (error) {
    const said = describe(error);
    if (row.kind === 'notify' && isEmailOff(said)) {
      await giveUpEffect(effectId, said);
      await writeSnapshot(EMAIL_OFF_SNAPSHOT, { at: new Date().toISOString(), error: said });
      console.warn(`effect notify given up: outgoing email is off: ${effectId}`);
      return;
    }
    await markEffectFailed(effectId, said);
    const tries = row.attempts + 1;
    console.warn(`effect ${row.kind} failed (try ${tries}): ${effectId}`);
    // Tried again soon, not only by tomorrow's sweep, each time a little later.
    if (tries < MAX_EFFECT_ATTEMPTS) await enqueue({ type: 'effect', effectId }, retryDelay(tries));
  }
}
