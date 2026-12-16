/**
 * What a check says about a sore spot that healed on the places it touched: the incident, when
 * it healed, how each follow-up counted and the record it rests on, the stopgap and its cleanup
 * task. Read from state and the ledger: it changes nothing and heals nothing. The note takes
 * the same form a card would, so a viewer who may not read the incident learns only whom to ask.
 */
import { healingsToName, inCompletionOrder, isRecentHealing } from '../../core/healed';
import type { CardForm } from '../../shared/domain';
import { shippedWords } from '../../shared/healingWords';
import type { EffectiveSettings } from '../../shared/settings';
import type { HealedNote, ShippedFollowUp } from '../../shared/views/card';
import type { SoreSpotWithState } from '../store/rows';
import type { FollowUp } from './followUps';
import { bySoreSpot, loadFollowUps } from './followUps';
import { toRelatedIncident } from './refs';
import { findCleanup } from './stopgaps';

export interface HealedInput {
  /** Healed sore spots on the checked places, or of the named work item. */
  healed: readonly SoreSpotWithState[];
  /** The sore spots that still speak on the same places. */
  live: readonly SoreSpotWithState[];
  settings: EffectiveSettings;
  /** The audience rule, as the check applies it to its cards. */
  formOf: (soreSpot: SoreSpotWithState) => Promise<CardForm>;
}

const shippedOf = (followUps: readonly FollowUp[]): ShippedFollowUp[] =>
  inCompletionOrder(
    followUps
      .filter((followUp) => followUp.evaluation.counts)
      .map((followUp) => shippedWords(followUp.item.itemKey, followUp.evaluation)),
  );

async function noteOf(
  soreSpot: SoreSpotWithState,
  form: CardForm,
  followUps: readonly FollowUp[],
): Promise<HealedNote> {
  const base = { soreSpotId: soreSpot.id, form, team: soreSpot.team };
  if (form === 'restricted') return base;
  return {
    ...base,
    story: {
      incident: toRelatedIncident(soreSpot),
      healedAt: soreSpot.stateAt,
      shipped: shippedOf(followUps),
      stopgap: soreSpot.stopgap?.trim() || undefined,
      cleanup: await findCleanup(soreSpot.id),
    },
  };
}

export async function readHealedNotes(
  input: HealedInput,
  now: Date = new Date(),
): Promise<HealedNote[]> {
  const recent = input.healed.filter((soreSpot) => isRecentHealing(soreSpot, now));
  if (recent.length === 0) return [];
  const followUps = bySoreSpot(await loadFollowUps(recent, input.settings));
  const subjects = recent.map((soreSpot) => ({
    ...soreSpot,
    verdicts: (followUps.get(soreSpot.id) ?? []).map((followUp) => followUp.evaluation.verdict),
  }));
  const byId = new Map(recent.map((soreSpot) => [soreSpot.id, soreSpot]));
  const named = healingsToName(subjects, input.live, now).flatMap((id) => byId.get(id) ?? []);
  return Promise.all(
    named.map(async (soreSpot) =>
      noteOf(soreSpot, await input.formOf(soreSpot), followUps.get(soreSpot.id) ?? []),
    ),
  );
}
