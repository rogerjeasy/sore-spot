/** The tool an agent with the repository uses to report a renamed or moved file. */
import { followRename } from '../services/renames';
import type { RenameResult } from '../services/renames';
import { text, tool } from './actions';
import { requesterOf } from './requesters';

/** Says nothing about which sore spots, so a restricted incident stays unnamed. */
const renderRename = (result: RenameResult): string =>
  result.followed
    ? `Sore Spot now matches ${result.to} wherever ${result.from} was a known place. The old path still matches too, and the rename is kept in each sore spot's history with your name.`
    : `No sore spot names ${result.from}. There was nothing to follow.`;

export const reportRenamedFile = tool(async (payload, actor) => {
  const result = await followRename(
    {
      from: text(payload.from),
      to: text(payload.to),
      repository: text(payload.repository) || undefined,
    },
    await requesterOf(actor.accountId),
  );
  return renderRename(result);
});
