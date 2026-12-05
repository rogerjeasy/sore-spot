/**
 * The hunt (architecture, section 10.2): the owner asks for one; an agent with the
 * repository pulls the brief in one short tool call, searches by itself, and reports the
 * places in a second. Its proposals join the review like any reported place: they warn
 * nobody until the owner approves each one.
 */
import { isSilent } from '../../shared/domain';
import type { HuntView } from '../../shared/views/hunt';
import type { Requester } from '../requester';
import { latestCard } from '../store/catalogue/cards';
import { createHunt, isActive, latestHuntOf, markClosed } from '../store/catalogue/hunts';
import { recordDecision } from '../store/ledger/decisions';
import type { HuntRow, SoreSpotWithState } from '../store/rows';
import { requireOwner } from './owner';
import { toPerson } from './refs';
import { UserError } from './workItems';

export const toHuntView = (hunt: HuntRow): HuntView => ({
  id: hunt.id,
  status: hunt.status,
  requestedBy: toPerson(hunt.requestedByAccountId, hunt.requestedByName),
  requestedAt: hunt.requestedAt,
  takenAt: hunt.takenAt,
  reportedAt: hunt.reportedAt,
  proposed: hunt.proposed,
});

/** The newest hunt of a sore spot, for its review page. */
export async function readHunt(soreSpotId: string): Promise<HuntView | undefined> {
  const hunt = await latestHuntOf(soreSpotId);
  return hunt ? toHuntView(hunt) : undefined;
}

/** A hunt searches for the cause the owner approved, so it needs approved words. */
async function requireHuntable(soreSpot: SoreSpotWithState): Promise<void> {
  if (isSilent(soreSpot.state))
    throw new UserError('This sore spot no longer speaks. A hunt would warn nobody.');
  const card = await latestCard(soreSpot.id);
  if (card?.status !== 'approved' || !card.watchFor.trim())
    throw new UserError('Approve the card first: the hunt searches for its "Watch for" words.');
  const latest = await latestHuntOf(soreSpot.id);
  if (latest && isActive(latest))
    throw new UserError('A hunt is already waiting for an agent. Close it to ask for a new one.');
}

const decide = (soreSpot: SoreSpotWithState, by: Requester, kind: string, reason: string) =>
  recordDecision({
    soreSpotId: soreSpot.id,
    kind,
    byAccountId: by.accountId,
    byName: by.name,
    reason,
    world: soreSpot.world,
  });

export async function requestHunt(soreSpotId: string, by: Requester): Promise<void> {
  const soreSpot = await requireOwner(soreSpotId);
  await requireHuntable(soreSpot);
  await createHunt({
    soreSpotId,
    requestedByAccountId: by.accountId,
    requestedByName: by.name,
    world: soreSpot.world,
  });
  await decide(soreSpot, by, 'request_hunt', 'Asked an agent to hunt for the same cause elsewhere');
}

export async function closeHunt(soreSpotId: string, by: Requester): Promise<void> {
  const soreSpot = await requireOwner(soreSpotId);
  const latest = await latestHuntOf(soreSpotId);
  if (!latest || !isActive(latest)) throw new UserError('No hunt is waiting.');
  await markClosed(latest.id);
  await decide(soreSpot, by, 'close_hunt', 'Closed the hunt before an agent reported');
}
