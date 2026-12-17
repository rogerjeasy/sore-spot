/**
 * The lifecycle service: evaluates every sore spot that may have changed state, writes
 * the transition with what the rule saw, and starts the effects of the change.
 * No surface and no model can cause a transition (architecture, section 7.2).
 */
import { countedAtHealing, decideLifecycle } from '../../core/lifecycle';
import type { SoreSpotState } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import { approvedCards } from '../store/catalogue/cards';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { nowIso } from '../store/db';
import { appendTransition, latestTransition } from '../store/ledger/transitions';
import type { SoreSpotRow, TransitionCause, TransitionRow } from '../store/rows';
import { readSettings } from '../store/support/settings';
import type { FollowUp } from './followUps';
import { loadFollowUps } from './followUps';
import { isAcceptanceActive, readAcceptance } from './acceptanceTerms';
import { settleWaiting } from './healing';
import { recheckCoverageAtDone } from './pipelineCoverage';

export interface Settled {
  soreSpotId: string;
  state: SoreSpotState;
  changed: boolean;
  transition?: TransitionRow;
}

export interface SettleOptions {
  cause: TransitionCause;
  fromScan?: boolean;
  settings?: EffectiveSettings;
  /**
   * A sore spot that fails to settle is logged and the rest go on: the daily repair is not
   * stopped by one bad record. A person's own action leaves it off, and sees the failure.
   */
  keepGoing?: boolean;
}

interface Subject {
  soreSpot: Pick<SoreSpotRow, 'id' | 'incidentId'>;
  current: SoreSpotState | undefined;
}

/** What the rule saw, kept with the transition so that a healing can be shown, not only claimed. */
const evidenceOf = (subject: Subject, followUps: readonly FollowUp[]): unknown => ({
  incidentId: subject.soreSpot.incidentId,
  readAt: nowIso(),
  followUps: followUps.map((followUp) => ({ ...followUp.evaluation, title: followUp.item.title })),
});

/** For a healed sore spot, the follow-ups that counted when it healed: they keep the healing. */
async function healedWith(subject: Subject): Promise<string[] | undefined> {
  if (subject.current !== 'healed') return undefined;
  const transition = await latestTransition(subject.soreSpot.id);
  return transition?.state === 'healed' ? countedAtHealing(transition.evidence) : undefined;
}

/** Evaluates one sore spot against fresh records and writes down the result. */
export async function settle(subject: Subject, options: SettleOptions): Promise<Settled> {
  const settings = options.settings ?? (await readSettings());
  const { id } = subject.soreSpot;
  const [followUps, cards, healed] = await Promise.all([
    loadFollowUps([subject.soreSpot], settings, { fresh: true }),
    approvedCards([id]),
    healedWith(subject),
  ]);
  const terms = subject.current === 'accepted' ? await readAcceptance(id) : undefined;
  const context = {
    current: subject.current,
    approved: cards.length > 0,
    fromScan: options.fromScan,
    acceptanceActive: isAcceptanceActive(terms),
    healedWith: healed,
    installedAt: settings.site.installedAt,
  };
  const result = decideLifecycle(
    context,
    followUps.map((followUp) => followUp.evaluation),
  );
  const transition = result.changed
    ? await appendTransition({
        soreSpotId: id,
        state: result.state,
        cause: options.cause,
        evidence: evidenceOf(subject, followUps),
      })
    : undefined;
  // Another writer got there first: its evaluation starts the effects.
  if (result.changed && !transition) return { soreSpotId: id, state: result.state, changed: false };
  // Waiting work follows its own follow-up, whether or not the sore spot changed state.
  await settleWaiting(followUps, transition);
  return { soreSpotId: id, state: result.state, changed: transition !== undefined, transition };
}

/** Re-evaluates sore spots that already have a state. */
export async function settleSoreSpots(
  ids: readonly string[],
  options: SettleOptions,
): Promise<Settled[]> {
  const settings = options.settings ?? (await readSettings());
  const soreSpots = await findSoreSpots(ids);
  const settled: Settled[] = [];
  for (const soreSpot of soreSpots) {
    try {
      settled.push(await settle({ soreSpot, current: soreSpot.state }, { ...options, settings }));
    } catch (error) {
      if (!options.keepGoing) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`sore spot ${soreSpot.id} could not be settled: ${reason}`);
    }
  }
  return settled;
}

/** A follow-up changed: every sore spot it would heal is evaluated, so shared ones heal together. */
export async function settleForWorkItem(
  workItemId: string,
  cause: TransitionCause,
): Promise<Settled[]> {
  // Done may have come after a pipeline's last report: its coverage is judged again first.
  await recheckCoverageAtDone(workItemId);
  const roles = await listRolesOfWorkItems([workItemId]);
  const soreSpotIds = [...new Set(roles.map((role) => role.soreSpotId))];
  return settleSoreSpots(soreSpotIds, { cause });
}
