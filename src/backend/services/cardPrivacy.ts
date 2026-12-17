/**
 * What a card may name when no person is looking (a code host's check, an agent with no
 * browsable viewer): nobody's rights can be asked, so a work item is named only when Jira, read
 * as the app, says it carries no security level. A failed read names none: it fails closed.
 */
import { searchIssues } from '../jira/issues';
import { chunks } from '../jobs/budget';
import { IDS_PER_SEARCH } from './readers';

/** Jira's own ids; a sample record's id is not one, and has no security level. */
const isJiraId = (id: string): boolean => /^\d+$/.test(id);

/** Of these Jira work items, the ones with no security level, read as the app. */
export async function withoutSecurityLevel(ids: readonly string[]): Promise<Set<string>> {
  const asked = [...new Set(ids)].filter(isJiraId);
  try {
    const found = [];
    for (const batch of chunks(asked, IDS_PER_SEARCH))
      found.push(
        ...(await searchIssues(`id in (${batch.join(', ')})`, { as: 'app', limit: batch.length })),
      );
    return new Set(found.filter((issue) => !issue.hasSecurityLevel).map((issue) => issue.id));
  } catch {
    return new Set();
  }
}

/** Of these work items, the ones a card read by no person may name: samples, and the unsecured. */
export async function nameableWithNoViewer(ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const open = await withoutSecurityLevel(ids);
  return new Set(ids.filter((id) => !isJiraId(id) || open.has(id)));
}
