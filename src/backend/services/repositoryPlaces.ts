/**
 * The owner decides a repository a deployment record proposed. The same act as approving a
 * reported file: a named person, with the right to edit the incident, and the decision keeps
 * their name. Approved, a change in that repository gets a planning note, matched by
 * repository only: shown, never counted. Turned down, it matches nothing and is not proposed
 * again.
 */
import type { Requester } from '../requester';
import { listEntries, updateEntry } from '../store/catalogue/footprint';
import { recordDecision } from '../store/ledger/decisions';
import { requireOwner } from './owner';
import { UserError } from './workItems';

export interface RepositoryDecision {
  soreSpotId: string;
  entryId: string;
  approve: boolean;
}

export async function decideRepositoryPlace(
  decision: RepositoryDecision,
  by: Requester,
): Promise<string> {
  const soreSpot = await requireOwner(decision.soreSpotId);
  if (soreSpot.state === 'healed' || soreSpot.state === 'retired')
    throw new UserError('This sore spot is silent. Its files and services can no longer change.');
  const entry = (await listEntries(soreSpot.id)).find(
    (each) => each.id === decision.entryId && each.kind === 'repo',
  );
  if (!entry) throw new UserError('This repository is not proposed here.');
  if (entry.status !== 'proposed')
    throw new UserError('This repository was already decided. Reload to see it.');
  await updateEntry(entry.id, { status: decision.approve ? 'approved' : 'removed' });
  const name = entry.label ?? entry.repository ?? 'the repository';
  await recordDecision({
    soreSpotId: soreSpot.id,
    kind: decision.approve ? 'approve_repository' : 'reject_repository',
    byAccountId: by.accountId,
    byName: by.name,
    reason: entry.reason ? `${name}: from ${entry.reason}` : name,
    world: soreSpot.world,
  });
  return decision.approve
    ? `Approved, with your name: ${name}. A change there now gets a planning note, matched by repository only. Name its files to make it count.`
    : `${name} was turned down. It matches nothing and will not be proposed again.`;
}
