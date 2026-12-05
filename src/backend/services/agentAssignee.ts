/** The agent a work item is assigned to, if any: the one a go-ahead comment addresses. */
import { isAgentAccount } from '../jira/accounts';
import { findWorkItem } from '../store/catalogue/workItems';

export async function agentAssigneeOf(workItemId: string): Promise<string | undefined> {
  const accountId = (await findWorkItem(workItemId))?.assigneeAccountId;
  return accountId && (await isAgentAccount(accountId)) ? accountId : undefined;
}
