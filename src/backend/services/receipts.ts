/**
 * The healing receipt, re-injuries, the held count and follow-up debt. All of it is read
 * from records that already exist: incident dates, heal transitions, touches, answers and
 * the waiting list. Nothing here is stored.
 */
import { debtByWeek, trimLeadingEmpty } from '../../core/debt';
import type { Reinjury } from '../../core/reinjury';
import { countHeld, findReinjuries, firstReinjuryOf } from '../../core/reinjury';
import { daysBetween } from '../../core/target';
import type { World } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import type { DebtPoint, HealingReceipt, HeldCount } from '../../shared/views/receipt';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { currentAnswers } from '../store/ledger/answers';
import { touchesSince } from '../store/ledger/touches';
import { listReleasedBy } from '../store/ledger/waiting';
import type { SoreSpotWithState } from '../store/rows';
import { loadFollowUps } from './followUps';
import { targetOf } from './pressure';
import { allRepeatsIn } from './repeats';

const BEGINNING = '1970-01-01T00:00:00.000Z';
const HELD_AFTER_DAYS = 30;

/** One world's sore spots and the re-injuries among them, read once and shared. */
export interface Healing {
  soreSpots: SoreSpotWithState[];
  reinjuries: Reinjury[];
}

export async function readHealing(world: World): Promise<Healing> {
  const soreSpots = await listSoreSpots({ world });
  const reinjuries = findReinjuries(await allRepeatsIn(soreSpots), soreSpots);
  return { soreSpots, reinjuries };
}

export const heldCount = (healing: Healing, now = new Date()): HeldCount =>
  countHeld(healing.soreSpots, healing.reinjuries, now, HELD_AFTER_DAYS);

const endedAt = (soreSpot: SoreSpotWithState): string | undefined =>
  soreSpot.state === 'healed' || soreSpot.state === 'retired' ? soreSpot.stateAt : undefined;

/** Sore spots not yet healed, week by week, for the last year. */
export const debtOf = (healing: Healing, now = new Date()): DebtPoint[] =>
  trimLeadingEmpty(
    debtByWeek(
      healing.soreSpots.map((soreSpot) => ({
        occurredAt: soreSpot.occurredAt,
        endedAt: endedAt(soreSpot),
      })),
      now,
    ),
  );

const countBy = <T>(rows: readonly T[], idOf: (row: T) => string, keyOf: (row: T) => string) => {
  const sets = new Map<string, Set<string>>();
  for (const row of rows) sets.set(idOf(row), (sets.get(idOf(row)) ?? new Set()).add(keyOf(row)));
  return (id: string): number => sets.get(id)?.size ?? 0;
};

async function releasedCounter(healed: readonly SoreSpotWithState[], settings: EffectiveSettings) {
  const followUps = await loadFollowUps(healed, settings);
  const ids = [...new Set(followUps.map((followUp) => followUp.item.id))];
  const released = (await Promise.all(ids.map((id) => listReleasedBy(id)))).flat();
  return countBy(
    released,
    (row) => row.soreSpotId,
    (row) => row.workItemId,
  );
}

function reinjuredOf(reinjury: Reinjury | undefined, healing: Healing) {
  if (!reinjury) return undefined;
  const later = healing.soreSpots.find((soreSpot) => soreSpot.id === reinjury.laterId);
  return later
    ? {
        // Only a shared story is named, as everywhere one sore spot names another.
        incidentKey: later.audience === 'shared' ? later.incidentKey : undefined,
        occurredAt: later.occurredAt,
        daysAfterHealing: reinjury.daysAfterHealing,
      }
    : undefined;
}

/** A receipt for each healed sore spot given, by its id. */
export async function receiptsFor(
  healed: readonly SoreSpotWithState[],
  healing: Healing,
  settings: EffectiveSettings,
  now = new Date(),
): Promise<Map<string, HealingReceipt>> {
  const subjects = healed.filter((soreSpot) => soreSpot.state === 'healed');
  const ids = subjects.map((soreSpot) => soreSpot.id);
  if (ids.length === 0) return new Map();
  const [touches, answers, released] = await Promise.all([
    touchesSince(ids, BEGINNING),
    currentAnswers(ids),
    releasedCounter(subjects, settings),
  ]);
  const runInto = countBy(
    touches,
    (row) => row.soreSpotId,
    (row) => row.changeKey,
  );
  const changed = countBy(
    answers.filter((answer) => answer.kind === 'plan_changed'),
    (row) => row.soreSpotId,
    (row) => row.changeKey,
  );
  const firsts = firstReinjuryOf(healing.reinjuries);
  return new Map(
    subjects.map((soreSpot) => {
      const tookDays = daysBetween(soreSpot.occurredAt, soreSpot.stateAt);
      const targetWeeks = targetOf([soreSpot], settings);
      const reinjured = reinjuredOf(firsts.get(soreSpot.id), healing);
      const sinceHealed = daysBetween(soreSpot.stateAt, now.toISOString());
      const receipt: HealingReceipt = {
        occurredAt: soreSpot.occurredAt,
        healedAt: soreSpot.stateAt,
        tookDays,
        targetWeeks,
        withinTarget: tookDays <= targetWeeks * 7,
        runInto: runInto(soreSpot.id),
        plansChanged: changed(soreSpot.id),
        workReleased: released(soreSpot.id),
        reinjured,
        heldDays: !reinjured && sinceHealed >= HELD_AFTER_DAYS ? sinceHealed : undefined,
      };
      return [soreSpot.id, receipt] as const;
    }),
  );
}

/** The receipt of one sore spot, for its review. Only a healed sore spot has one. */
export async function receiptOf(
  soreSpot: SoreSpotWithState,
  settings: EffectiveSettings,
): Promise<HealingReceipt | undefined> {
  if (soreSpot.state !== 'healed') return undefined;
  const healing = await readHealing(soreSpot.world);
  return (await receiptsFor([soreSpot], healing, settings)).get(soreSpot.id);
}
