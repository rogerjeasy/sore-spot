/**
 * The lifecycle service: evaluates every sore spot that may have changed state, writes
 * the transition with what the rule saw, and starts the effects of the change.
 * No surface and no model can cause a transition (architecture, section 7.2).
 */
import { decideLifecycle } from '../../core/lifecycle';
import type { SoreSpotState } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import { approvedCards } from '../store/catalogue/cards';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { nowIso } from '../store/db';
import { appendTransition } from '../store/ledger/transitions';
import type { SoreSpotRow, TransitionCause, TransitionRow } from '../store/rows';
import { readSettings } from '../store/support/settings';
import type { FollowUp } from './followUps';
import { loadFollowUps } from './followUps';
import { isAcceptanceActive, readAcceptance } from './acceptanceTerms';
import { afterHealing, afterReopening, finishHealing } from './healing';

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

async function startEffects(
  previous: SoreSpotState | undefined,
  transition: TransitionRow,
  followUps: readonly FollowUp[],
): Promise<void> {
  if (transition.state === 'healed') await afterHealing(transition, followUps);
  if (transition.state === 'open' && previous === 'healed')
    await afterReopening(transition, followUps);
}

/** Evaluates one sore spot against fresh records and writes down the result. */
export async function settle(subject: Subject, options: SettleOptions): Promise<Settled> {
  const settings = options.settings ?? (await readSettings());
  const { id } = subject.soreSpot;
  const [followUps, cards] = await Promise.all([
    loadFollowUps([subject.soreSpot], settings, { fresh: true }),
    approvedCards([id]),
  ]);
  const terms = subject.current === 'accepted' ? await readAcceptance(id) : undefined;
  const context = {
    current: subject.current,
    approved: cards.length > 0,
    fromScan: options.fromScan,
    acceptanceActive: isAcceptanceActive(terms),
  };
  const result = decideLifecycle(
    context,
    followUps.map((followUp) => followUp.evaluation),
  );
  if (!result.changed) {
    if (result.state === 'healed') await finishHealing(id, followUps);
    return { soreSpotId: id, state: result.state, changed: false };
  }
  const transition = await appendTransition({
    soreSpotId: id,
    state: result.state,
    cause: options.cause,
    evidence: evidenceOf(subject, followUps),
  });
  if (transition) await startEffects(subject.current, transition, followUps);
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
    settled.push(await settle({ soreSpot, current: soreSpot.state }, { ...options, settings }));
  }
  return settled;
}

/** A follow-up changed: every sore spot it would heal is evaluated, so shared ones heal together. */
export async function settleForWorkItem(
  workItemId: string,
  cause: TransitionCause,
): Promise<Settled[]> {
  const roles = await listRolesOfWorkItems([workItemId]);
  const soreSpotIds = [...new Set(roles.map((role) => role.soreSpotId))];
  return settleSoreSpots(soreSpotIds, { cause });
}
