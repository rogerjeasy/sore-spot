/**
 * Work is assigned to an agent (architecture, section 10.6). A comment is the only carrier
 * every agent reads, so the work item gets one: what a check would say about it, and the
 * instruction to check before editing. It is the single exception to Sore Spot's rule of
 * quietness, written once per work item, and every limited sore spot keeps its restricted
 * form because everyone who sees the work item reads the comment.
 */
import { renderForAgent } from '../../shared/agentText';
import { isAgentAccount, keyOfWorkItem } from '../jira/accounts';
import { requestChange } from '../writer/effects';
import { check } from './check';
import { SIGNATURE } from './healing';

const HEAD =
  'This work item is assigned to an agent. Sore Spot puts here what a check says about it, so the agent reads it before it edits:';
const TAIL =
  'Before changing any file, call Sore Spot’s check-change tool with this work item and the files, and answer where a card asks.';

export async function noteAgentAssignee(workItemId: string, accountId: string): Promise<void> {
  if (!(await isAgentAccount(accountId))) return;
  const workItemKey = await keyOfWorkItem(workItemId);
  if (!workItemKey) return;
  const result = await check({
    actor: { kind: 'agent', accountId },
    surface: 'tool',
    workItemKey,
    paths: [],
    preview: true,
    readers: ['app'],
    publicOnly: true,
  });
  if (result.outcome === 'nothing' || result.cards.length === 0) return;
  await requestChange(
    {
      kind: 'comment',
      issueId: workItemId,
      lines: [HEAD, ...renderForAgent(result).split('\n'), TAIL, SIGNATURE],
    },
    `agent-note:${workItemId}`,
  );
}
