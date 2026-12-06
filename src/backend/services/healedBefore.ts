/**
 * For a card: did this code heal once before, after an earlier incident? Then the new
 * incident is a re-injury, and the reader should know that the last cure did not hold.
 * Only shared stories are named, as everywhere a card names another incident.
 */
import type { World } from '../../shared/domain';
import type { HealedBefore } from '../../shared/views/card';
import type { SoreSpotWithState } from '../store/rows';
import { readHealing } from './receipts';

export async function healedBeforeOf(
  soreSpots: readonly SoreSpotWithState[],
): Promise<Map<string, HealedBefore>> {
  const ids = new Set(soreSpots.map((soreSpot) => soreSpot.id));
  const worlds = [...new Set(soreSpots.map((soreSpot) => soreSpot.world))] as World[];
  const found = new Map<string, HealedBefore>();
  for (const world of worlds) {
    const healing = await readHealing(world);
    const byId = new Map(healing.soreSpots.map((soreSpot) => [soreSpot.id, soreSpot]));
    // Nearest first: the cure that most recently failed here is the one to name.
    const ordered = healing.reinjuries
      .filter((reinjury) => ids.has(reinjury.laterId))
      .sort((a, b) => a.daysAfterHealing - b.daysAfterHealing);
    for (const reinjury of ordered) {
      const earlier = byId.get(reinjury.earlierId);
      if (!earlier || earlier.audience !== 'shared' || found.has(reinjury.laterId)) continue;
      found.set(reinjury.laterId, {
        key: earlier.incidentKey,
        title: earlier.incidentTitle,
        occurredAt: earlier.occurredAt,
        healedAt: earlier.stateAt,
        paths: reinjury.paths,
      });
    }
  }
  return found;
}
