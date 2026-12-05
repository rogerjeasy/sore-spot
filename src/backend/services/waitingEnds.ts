/**
 * Work that was waiting for a follow-up, and then ended on its own: done, closed without
 * being done, or deleted. It leaves the waiting list quietly: no comment, because nobody is
 * waiting any more. Its "waiting" link goes, and the follow-up's pressure is counted again.
 */
import type { IssueFacts } from '../jira/issueFacts';
import { enqueue } from '../jobs/queue';
import { listWaitingOf, recordWaitingEntry } from '../store/ledger/waiting';
import { requestChange } from '../writer/effects';

type Ending = 'done' | 'deleted';

const endingOf = (record: IssueFacts | undefined): Ending | undefined => {
  if (!record) return 'deleted';
  return record.statusCategory === 'done' ? 'done' : undefined;
};

/** Called whenever Sore Spot reads a work item again; does nothing unless it waited. */
export async function endWaitingIfOver(
  issueId: string,
  record: IssueFacts | undefined,
): Promise<void> {
  const ending = endingOf(record);
  if (!ending) return;
  const entries = await listWaitingOf(issueId);
  if (entries.length === 0) return;
  for (const entry of entries) {
    const { id: _id, at: _at, ...kept } = entry;
    const ref = `ended:${ending}:${issueId}`;
    await recordWaitingEntry({ ...kept, kind: 'released', ref });
    // A deleted work item has no links left to remove.
    if (ending === 'done')
      await requestChange(
        { kind: 'unlink_waiting', blockedId: entry.workItemId, blockerId: entry.followUpId },
        ref,
      );
  }
  await enqueue({ type: 'fields', followUpIds: [...new Set(entries.map((e) => e.followUpId))] });
}
