/** The tool an agent with the repository uses to report a renamed or moved file. */
import { followRename } from '../services/renames';
import type { RenameResult } from '../services/renames';
import { text, tool } from './actions';
import { requesterOf } from './requesters';

/** The same reply whatever was found, so the tool reveals nothing about which files are sore. */
const renderRename = (result: RenameResult): string =>
  `Thank you. If a sore spot names ${result.from}, it now matches ${result.to} as well. The old path still matches too.`;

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
