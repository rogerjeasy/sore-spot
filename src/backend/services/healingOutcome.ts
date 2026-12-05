/**
 * What a follow-up's shipping changed, said on its own panel once it counts. Everything is
 * read from state and the ledger: the healing itself already happened by the ordinary rule.
 */
import type { HealingOutcome } from '../../shared/views/healing';
import { listReleasedBy } from '../store/ledger/waiting';
import type { SoreSpotWithState } from '../store/rows';
import { readableIds } from './readers';
import { toRelatedIncident } from './refs';
import { readStopgapNotes } from './stopgaps';

export async function readHealingOutcome(
  followUpId: string,
  soreSpots: readonly SoreSpotWithState[],
): Promise<HealingOutcome> {
  const readable = await readableIds(soreSpots);
  const visible = soreSpots.filter((soreSpot) => readable.has(soreSpot.id));
  const [released, stopgaps] = await Promise.all([
    listReleasedBy(followUpId),
    readStopgapNotes(visible),
  ]);
  const inState = (state: SoreSpotWithState['state']) =>
    visible.filter((soreSpot) => soreSpot.state === state).map(toRelatedIncident);
  return {
    healed: inState('healed'),
    stillOpen: inState('open'),
    toldToGoAhead: released.map((entry) => ({
      id: entry.workItemId,
      key: entry.workItemKey,
      title: entry.workItemTitle,
    })),
    stopgaps,
  };
}
