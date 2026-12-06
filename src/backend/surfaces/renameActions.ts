/** The tool an agent with the repository uses to report a renamed or moved file. */
import type { Rename } from '../services/renames';
import { reportRename } from '../services/renames';
import { extraTool, text } from './actions';
import { requesterOf } from './requesters';

/** The same reply whatever was found, so the tool reveals nothing about which files are sore. */
const renderRename = (rename: Rename): string =>
  `Thank you. If a sore spot names ${rename.from}, its incident's owner is asked to confirm ${rename.to} as its new path. Until then the old path still matches, and the new one does not.`;

export const reportRenamedFile = extraTool(async (payload, actor) => {
  const result = await reportRename(
    {
      from: text(payload.from),
      to: text(payload.to),
      repository: text(payload.repository) || undefined,
    },
    await requesterOf(actor.accountId),
  );
  return renderRename(result);
});
