/**
 * The owner approves, at once, every file one merged pull request proposed. It is the same
 * act as approving each file at review: a named person, with the right to edit the incident,
 * turns proposed places into approved ones, and the decision keeps their name.
 */
import { plural } from '../../shared/format';
import type { Requester } from '../requester';
import { listEntries, updateEntry } from '../store/catalogue/footprint';
import { recordDecision } from '../store/ledger/decisions';
import { requireOwner } from './owner';
import { UserError } from './workItems';

export interface PullRequestApproval {
  soreSpotId: string;
  /** The pull request as each of its places names it: "pull request #12 in acme/payments". */
  pullRequest: string;
}

export async function approvePullRequestFiles(
  approval: PullRequestApproval,
  by: Requester,
): Promise<string> {
  const soreSpot = await requireOwner(approval.soreSpotId);
  if (soreSpot.state === 'healed' || soreSpot.state === 'retired')
    throw new UserError('This sore spot is silent. Its files and services can no longer change.');
  const waiting = (await listEntries(soreSpot.id)).filter(
    (entry) =>
      entry.source === 'pull_request' &&
      entry.status === 'proposed' &&
      entry.reason === approval.pullRequest,
  );
  if (waiting.length === 0)
    throw new UserError('These files were already decided. Reload to see them.');
  for (const entry of waiting) await updateEntry(entry.id, { status: 'approved' });
  const paths = waiting.map((entry) => entry.path ?? entry.placeKey);
  await recordDecision({
    soreSpotId: soreSpot.id,
    kind: 'approve_files',
    byAccountId: by.accountId,
    byName: by.name,
    reason: `${plural(paths.length, 'file')} from ${approval.pullRequest}, approved together`,
    detail: { lines: paths },
    world: soreSpot.world,
  });
  return `Approved, with your name: ${plural(paths.length, 'file')} from ${approval.pullRequest}. They now count among the files this sore spot sits on.`;
}
