/**
 * Where a sample load stopped. Each Jira record the loader makes is written down as it is
 * made, so a load that failed keeps its project and records, and loading again makes only
 * what is missing. Plain functions over the list of what was made: no platform imports.
 */
import type { ProjectRef } from '../jira/projects';
import type { CreatedIssue } from '../jira/writes';
import type { CreatedRecordRow } from '../store/rows';
import type { Ref, SampleIssue } from './types';

/**
 * The batch every row of a sample world is written under. Named for the first world, and kept,
 * so a load that stopped before there were two still resumes. One world is loaded at a time.
 */
export const SAMPLE_BATCH = 'fernhill';
/** The row that says every story link was made. Links are quiet, so they are made as one step. */
export const LINKS_DONE = 'links-done';

export type MadeRecord = Omit<CreatedRecordRow, 'id' | 'createdAt' | 'origin' | 'batchId'>;

export interface LoadProgress {
  project?: ProjectRef;
  /** The components already made, by name. */
  components: Set<string>;
  /** The work items already made, by the story's own name for them. */
  issues: Map<Ref, CreatedIssue>;
  linked: boolean;
}

/** Reads the list of what was made. Rows of another batch, or another kind, are left alone. */
export function progressOf(rows: readonly CreatedRecordRow[], projectName: string): LoadProgress {
  const ours = rows.filter((row) => row.batchId === SAMPLE_BATCH);
  const project = ours.find((row) => row.kind === 'project' && row.recordKey);
  const named = (kind: CreatedRecordRow['kind']) =>
    ours.filter((row) => row.kind === kind && row.recordKey);
  return {
    project: project && {
      id: project.recordId,
      key: project.recordKey as string,
      name: project.title ?? projectName,
    },
    components: new Set(named('component').map((row) => row.recordKey as string)),
    // A work item's row keeps the story's name for it in its title.
    issues: new Map(
      named('issue')
        .filter((row) => row.title)
        .map((row) => [row.title as Ref, { id: row.recordId, key: row.recordKey as string }]),
    ),
    linked: ours.some((row) => row.kind === 'link' && row.recordId === LINKS_DONE),
  };
}

export const isResumed = (progress: LoadProgress): boolean => progress.project !== undefined;

export const missingServices = (services: readonly string[], progress: LoadProgress): string[] =>
  services.filter((name) => !progress.components.has(name));

export const missingIssues = (
  issues: readonly SampleIssue[],
  progress: LoadProgress,
): SampleIssue[] => issues.filter((issue) => !progress.issues.has(issue.ref));

/** What to write down for work items Jira has just made, in the order they were asked for. */
export const madeIssues = (
  issues: readonly SampleIssue[],
  created: readonly CreatedIssue[],
): MadeRecord[] =>
  created.flatMap((record, index) => {
    const issue = issues[index];
    return issue
      ? [{ kind: 'issue' as const, recordId: record.id, recordKey: record.key, title: issue.ref }]
      : [];
  });

/** The records whose status still has to move: those not yet in the category the story gives. */
export function stillToMove<T extends { id: string; issue: Pick<SampleIssue, 'status'> }>(
  records: readonly T[],
  current: ReadonlyMap<string, string>,
): T[] {
  return records.filter(
    (record) => record.issue.status !== 'todo' && current.get(record.id) !== record.issue.status,
  );
}
