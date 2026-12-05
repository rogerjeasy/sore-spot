/**
 * The two hunt tools (architecture, decision D16): short calls an agent with the repository
 * pulls. The search itself happens on the agent's side, between the two.
 */
import { nextHuntBrief, reportHunt } from '../services/huntAgent';
import { UserError } from '../services/workItems';
import { readSettings } from '../store/support/settings';
import { text, tool } from './actions';
import { renderBrief, renderHuntReport } from './huntText';
import { requesterOf } from './requesters';

export const takeHuntBrief = tool(async (payload, actor) => {
  const incident = text(payload.incident).toUpperCase() || undefined;
  return renderBrief(await nextHuntBrief(await requesterOf(actor.accountId), incident));
});

export const reportHuntPlaces = tool(async (payload, actor) => {
  const huntId = text(payload.huntId);
  if (!huntId) throw new UserError('Name the hunt, by the id its brief gave.');
  const by = await requesterOf(actor.accountId);
  return renderHuntReport(await reportHunt(huntId, text(payload.places), by, await readSettings()));
});
