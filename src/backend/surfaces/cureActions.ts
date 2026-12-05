/** The cure brief tool: an agent asked to build a follow-up fetches what it needs to know. */
import { incidentAccess } from '../jira/viewerReader';
import { cureBriefLines } from '../services/cureBrief';
import { UserError } from '../services/workItems';
import { findWorkItemByKey } from '../store/catalogue/workItems';
import { text, tool } from './actions';

export const getCureBrief = tool(async (payload) => {
  const key = text(payload.followUp).toUpperCase() || payload.context?.jira?.issueKey;
  if (!key) throw new UserError('Name the follow-up, by its key.');
  const item = await findWorkItemByKey(key);
  // Someone who may not read the follow-up in Jira learns nothing of it, not even that it exists.
  if (!item || (await incidentAccess(item.id)) !== 'can_read')
    throw new UserError(`${key} is not a follow-up Sore Spot knows.`);
  // The agent reads for the person it works for: limited stories follow their audience.
  return (await cureBriefLines(item, false)).join('\n');
});
