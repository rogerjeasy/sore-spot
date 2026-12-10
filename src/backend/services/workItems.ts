/** Finding the work item a change belongs to, and keeping Sore Spot's copy of it. */
import type { EffectiveSettings } from '../../shared/settings';
import type { As } from '../jira/client';
import { JiraError } from '../jira/client';
import type { IssueFacts } from '../jira/issueFacts';
import { readRecord, toWorkItemRow } from '../jira/recordReader';
import { findWorkItem, saveWorkItem } from '../store/catalogue/workItems';
import type { WorkItemRow } from '../store/rows';

/** A request a person can correct: shown as it is, never logged as a fault. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
  }
}

/**
 * Sore Spot's copy of a work item, refreshed from Jira. The day it was created is kept,
 * and so is the day it was first seen done where Jira records none. Sample work keeps
 * its story's dates and its story's people.
 */
export function refreshedRow(
  record: IssueFacts,
  settings: EffectiveSettings,
  known?: WorkItemRow,
): WorkItemRow {
  const row = toWorkItemRow(record, settings, known?.world ?? 'real');
  if (!known) return row;
  const sample = known.world === 'sample';
  const keepsDoneAt = row.doneAt !== undefined && (sample || !record.resolvedAt);
  // Sample people are names, not Jira accounts: an unassigned sample record keeps its name.
  const keepsOwner = sample && !row.assigneeAccountId;
  return {
    ...row,
    createdAt: known.createdAt,
    doneAt: keepsDoneAt ? (known.doneAt ?? row.doneAt) : row.doneAt,
    assigneeName: keepsOwner ? known.assigneeName : row.assigneeName,
  };
}

export interface NamedWorkItem {
  item: WorkItemRow;
  /** The services this work item names: its components and its affected services. */
  services: string[];
}

async function readAsAnyOf(
  idOrKey: string,
  settings: EffectiveSettings,
  readers: readonly As[],
): Promise<IssueFacts | undefined> {
  for (const as of readers) {
    try {
      // A reader that ran decides: when a person may not see the work item, Jira's
      // answer is "not found" for them, and the app must not read it in their place.
      return await readRecord(idOrKey, settings, as);
    } catch (error) {
      // Jira answered and failed (throttled, down): fail closed, never retry as the app.
      if (error instanceof JiraError) throw error;
      // The platform could not make the call at all, such as a call with no person
      // behind it: that reader is skipped, and the next one is asked.
    }
  }
  return undefined;
}

/**
 * Resolves the work item a change names, and remembers it. A work item that Sore Spot
 * already knows keeps its world, so sample work stays sample.
 */
export async function nameWorkItem(
  idOrKey: string,
  settings: EffectiveSettings,
  readers: readonly As[],
): Promise<NamedWorkItem> {
  const record = await readAsAnyOf(idOrKey.trim().toUpperCase(), settings, readers);
  if (!record) throw new UserError(`No work item ${idOrKey} was found, or you may not see it.`);
  const item = refreshedRow(record, settings, await findWorkItem(record.id));
  await saveWorkItem(item);
  return { item, services: record.services };
}
