/**
 * "Hand to an agent" (description, section 18.3): from a follow-up's pressure panel, a
 * person assigns the follow-up to an agent, and Sore Spot leaves the cure brief as a
 * comment that addresses it. The agent's work is reviewed as usual; nothing here decides.
 */
import type { AgentAccount } from '../jira/accounts';
import { assignableAgents, assignAsViewer } from '../jira/accounts';
import { canComment } from '../jira/viewerReader';
import type { Requester } from '../requester';
import { findWorkItem } from '../store/catalogue/workItems';
import { recordDecision } from '../store/ledger/decisions';
import { nowIso } from '../store/db';
import type { WorkItemRow } from '../store/rows';
import { requestChange } from '../writer/effects';
import { cureBriefLines, waitingSoreSpots } from './cureBrief';
import { SIGNATURE } from './healing';
import { UserError } from './workItems';

async function requireFollowUp(followUpId: string): Promise<WorkItemRow> {
  const item = await findWorkItem(followUpId);
  if (!item || (await waitingSoreSpots(item.id)).length === 0)
    throw new UserError('This work item is not a follow-up that a sore spot still waits for.');
  if (item.statusCategory === 'done') throw new UserError('This follow-up is already done.');
  return item;
}

/** The agents the viewer may hand this follow-up to. Empty when Jira offers none. */
export async function agentsFor(followUpId: string): Promise<AgentAccount[]> {
  const item = await requireFollowUp(followUpId);
  try {
    return await assignableAgents(item.itemKey);
  } catch {
    return [];
  }
}

export async function handToAgent(
  followUpId: string,
  agentAccountId: string,
  by: Requester,
): Promise<string> {
  const item = await requireFollowUp(followUpId);
  const agent = (await assignableAgents(item.itemKey)).find(
    (each) => each.accountId === agentAccountId,
  );
  if (!agent) throw new UserError('Jira does not let you assign this follow-up to that agent.');
  // The brief is a comment written for the viewer, so it needs their right to comment.
  if (!(await canComment(item.id)))
    throw new UserError('Handing a follow-up to an agent needs the right to comment on it.');
  await assignAsViewer(item.id, agent.accountId);
  const brief = await cureBriefLines(item, true);
  await requestChange(
    {
      kind: 'comment',
      issueId: item.id,
      mention: agent.accountId,
      lines: [
        `${by.name ?? 'A named person'} handed this follow-up to you, with its brief. Your work is reviewed as usual.`,
        ...brief,
        SIGNATURE,
      ],
    },
    `cure:${item.id}:${nowIso()}`,
  );
  for (const soreSpot of await waitingSoreSpots(item.id)) {
    await recordDecision({
      soreSpotId: soreSpot.id,
      kind: 'hand_to_agent',
      byAccountId: by.accountId,
      byName: by.name,
      reason: `${item.itemKey} handed to ${agent.name} with its cure brief`,
      world: soreSpot.world,
    });
  }
  return `${item.itemKey} is assigned to ${agent.name}, and its brief is on the work item as a comment.`;
}
