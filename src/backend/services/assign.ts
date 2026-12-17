/**
 * "Assign" from the ranking: the lead who reads what to ship next gives it to someone, there
 * and then. Jira assigns as the viewer, so Jira's own rule on who may assign applies, and a
 * refusal is said plainly.
 */
import { ASSIGN } from '../../shared/pressureWords';
import { assignAsViewer } from '../jira/accounts';
import { JiraError } from '../jira/client';
import { findWorkItem } from '../store/catalogue/workItems';
import { UserError } from './workItems';

export interface AssignInput {
  followUpId: string;
  accountId: string;
  /** The person's name as the picker showed it, for the reply only. */
  name?: string;
}

function refusal(error: unknown, key: string): Error {
  if (!(error instanceof JiraError)) return error as Error;
  if (error.forbidden || error.notFound) return new UserError(ASSIGN.notAllowed(key));
  if (error.status === 400) return new UserError(ASSIGN.notAssignable(key));
  return error;
}

export async function assignFollowUp(input: AssignInput): Promise<string> {
  const accountId = String(input.accountId ?? '').trim();
  if (!accountId) throw new UserError(ASSIGN.choose);
  const item = await findWorkItem(String(input.followUpId ?? ''));
  if (!item) throw new UserError(ASSIGN.unknown);
  try {
    await assignAsViewer(item.id, accountId);
  } catch (error) {
    throw refusal(error, item.itemKey);
  }
  return ASSIGN.done(item.itemKey, input.name?.trim() || undefined);
}
