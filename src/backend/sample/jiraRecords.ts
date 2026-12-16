/** The sample world's real Jira records: one project, its components, work items and links. */
import type { StatusCategory } from '../../shared/domain';
import { ANSWER_WORD } from '../../shared/words';
import { JiraError } from '../jira/client';
import { jqlText, searchIssues } from '../jira/issues';
import type { ProjectRef } from '../jira/projects';
import {
  createComponent,
  createIssues,
  createProjectWithFreeKey,
  findPlainIssueType,
} from '../jira/projects';
import type { CreatedIssue } from '../jira/writes';
import { linkBlockedBy, linkRelated, moveToCategory, setResolution } from '../jira/writes';
import type { Requester } from '../requester';
import { longDate } from './dates';
import type { LoadProgress, MadeRecord } from './resume';
import {
  isResumed,
  LINKS_DONE,
  madeIssues,
  missingIssues,
  missingServices,
  stillToMove,
} from './resume';
import type { PastChange, Ref, SampleIssue, SampleTouch, SampleWorld } from './types';

export interface CreatedRecord extends CreatedIssue {
  issue: SampleIssue;
}

export interface CreatedWorld {
  project: ProjectRef;
  records: Map<Ref, CreatedRecord>;
}

const PARALLEL = 6;

/** Runs a task for each item, a few at a time, so Jira is not asked for everything at once. */
export async function inBatches<T>(
  items: readonly T[],
  task: (item: T) => Promise<unknown>,
): Promise<void> {
  for (let start = 0; start < items.length; start += PARALLEL) {
    await Promise.all(items.slice(start, start + PARALLEL).map(task));
  }
}

const isPast = (change: Ref | PastChange): change is PastChange => typeof change !== 'string';
export const refOf = (change: Ref | PastChange): Ref => (isPast(change) ? change.storyKey : change);

/**
 * A past change is finished, unless it is still waiting or has not answered. A real change
 * from a public record merged on its day, and nobody was asked.
 */
function statusOfPast(touch: SampleTouch, change: PastChange): StatusCategory {
  if (change.source) return 'done';
  return touch.answer && touch.answer.kind !== 'waiting' ? 'done' : 'in_progress';
}

/** A past change's description: the file it changed, and how it was answered. */
function pastStory(touch: SampleTouch, change: PastChange): string {
  if (change.source) return realStory(touch, change.source);
  const changed = `A change to ${touch.place}, made while an incident's follow-up for that code was unfinished.`;
  if (!touch.answer) return `${changed} It has not been answered yet.`;
  return `${changed}\nWhen it was checked, it was answered “${ANSWER_WORD[touch.answer.kind]}”: ${touch.answer.line}`;
}

/** A real change: what it did, on which real day, and where to read it. */
const realStory = (touch: SampleTouch, source: string): string =>
  [
    `A real change to ${touch.place}, merged on ${longDate(touch.on)}, while a follow-up of an incident that touched this code was still open.`,
    'Nobody was asked about it: Sore Spot did not exist then. It is counted here as a run-in.',
    `Source: ${source}`,
  ].join('\n');

/** Every change that ran into a sore spot is a work item too, so every row can be opened. */
export function pastIssues(world: SampleWorld): SampleIssue[] {
  return world.touches.flatMap((touch) => {
    if (!isPast(touch.change)) return [];
    const status = statusOfPast(touch, touch.change);
    const { storyKey, title } = touch.change;
    const done = status === 'done' ? { doneOn: touch.on } : {};
    const description = pastStory(touch, touch.change);
    return [
      {
        ref: storyKey,
        storyKey,
        title,
        description,
        kind: 'work',
        status,
        createdOn: touch.on,
        ...done,
      },
    ];
  });
}

/** Its part of the story, then the line that says what it is. */
export const describe = (world: SampleWorld, issue: SampleIssue): string =>
  [issue.description ?? '', world.footer(issue)].filter(Boolean).join('\n');

/** Work items per request, and per line written down: a failure loses at most one batch. */
const ISSUES_PER_BATCH = 50;

async function createRecords(
  world: SampleWorld,
  plan: RecordPlan,
): Promise<Map<Ref, CreatedRecord>> {
  const { project, progress, remember } = plan;
  const issues = [...world.issues, ...pastIssues(world)];
  const missing = missingIssues(issues, progress);
  const issueTypeId = missing.length ? await findPlainIssueType(project.id) : '';
  for (let start = 0; start < missing.length; start += ISSUES_PER_BATCH) {
    const batch = missing.slice(start, start + ISSUES_PER_BATCH);
    const created = await createIssues(
      batch.map((issue) => ({
        projectId: project.id,
        issueTypeId,
        title: issue.title,
        description: describe(world, issue),
        labels: issue.labels,
        components: issue.services,
        priorityName: issue.priority,
      })),
    );
    for (const made of madeIssues(batch, created)) {
      await remember(made);
      progress.issues.set(made.title as Ref, { id: made.recordId, key: made.recordKey as string });
    }
  }
  return new Map(
    issues.flatMap((issue) => {
      const made = progress.issues.get(issue.ref);
      return made ? [[issue.ref, { ...made, issue }] as const] : [];
    }),
  );
}

/** Follows the story's links: each incident to its linked work, each waiting item to its follow-up. */
async function linkRecords(world: SampleWorld, records: Map<Ref, CreatedRecord>): Promise<void> {
  const idOf = (ref: Ref): string => (records.get(ref) as CreatedRecord).id;
  const related = world.soreSpots.flatMap((soreSpot) =>
    soreSpot.roles.map((role) => [idOf(soreSpot.incident), idOf(role.ref)] as const),
  );
  const waiting = world.touches.flatMap((touch) =>
    touch.answer?.waitsFor
      ? [[idOf(refOf(touch.change)), idOf(touch.answer.waitsFor)] as const]
      : [],
  );
  // A link is for the reader of Jira. The sample world works without it.
  const quietly = (link: Promise<unknown>) => link.catch(() => undefined);
  await inBatches(related, ([incidentId, workId]) => quietly(linkRelated(incidentId, workId)));
  await inBatches(waiting, ([blockedId, blockerId]) =>
    quietly(linkBlockedBy({ blockedId, blockerId })),
  );
}

/**
 * Where a load is resumed, some work items have moved already, and Jira offers no
 * transition to the status they are in. One search reads where they all are now.
 */
async function currentCategories(
  project: ProjectRef,
  records: Map<Ref, CreatedRecord>,
): Promise<Map<string, string>> {
  const found = await searchIssues(`project = ${jqlText(project.key)}`, {
    as: 'app',
    limit: records.size,
  });
  return new Map(found.map((issue) => [issue.id, issue.statusCategory]));
}

async function moveRecords(
  records: Map<Ref, CreatedRecord>,
  current: Map<string, string>,
): Promise<void> {
  const moving = stillToMove([...records.values()], current);
  await inBatches(moving, async (record) => {
    const moved = await moveToCategory(record.id, record.issue.status);
    if (!moved)
      throw new Error(`The sample work item ${record.key} could not be moved to its status.`);
  });
  // A declined follow-up shows the "accepted" decision. Where the site will not take the
  // resolution, the item stays plainly done and the rest of the story is unchanged.
  const declined = [...records.values()].filter((record) => record.issue.declined);
  await inBatches(declined, (record) =>
    setResolution(record.id, DECLINED_RESOLUTION).catch((error: unknown) =>
      console.warn(`sample: ${record.key} kept its resolution: ${String(error)}`),
    ),
  );
}

/** The resolution Jira's own templates use for work closed without being done. */
const DECLINED_RESOLUTION = "Won't Do";

const NUMBERED_KEYS = 30;

/**
 * A removed sample project sits in Jira's trash and keeps its key for sixty days,
 * so a site that loads the sample more than once needs more keys than the named ones.
 */
function keyCandidates(keys: readonly string[]): string[] {
  const first = keys[0] ?? 'SAMPLE';
  const numbered = Array.from({ length: NUMBERED_KEYS }, (_, index) => `${first}${index + 2}`);
  return [...keys, ...numbered];
}

export async function createProjectFor(world: SampleWorld, by: Requester): Promise<ProjectRef> {
  if (!by.accountId) throw new Error('The sample project needs a person to lead it.');
  const project = {
    name: world.project.name,
    description: world.project.description,
    leadAccountId: by.accountId,
  };
  try {
    return await createProjectWithFreeKey(project, keyCandidates(world.project.keys), 'app');
  } catch (error) {
    console.warn('The sample project could not be created by the app.', error);
    throw new Error(
      'Jira did not let Sore Spot create the sample project. A Jira admin can allow it.',
    );
  }
}

export interface RecordPlan {
  project: ProjectRef;
  /** What an earlier, failed load already made. It is not made again. */
  progress: LoadProgress;
  /** Writes down one record as soon as Jira has made it. */
  remember: (record: MadeRecord) => Promise<unknown>;
}

/** A component made by a load that stopped before writing it down is already there. */
async function createMissingComponents(world: SampleWorld, plan: RecordPlan): Promise<void> {
  const { project, progress, remember } = plan;
  await inBatches(missingServices(world.services, progress), async (name) => {
    try {
      await createComponent(project.key, name);
    } catch (error) {
      if (!(isResumed(progress) && error instanceof JiraError && error.status === 400)) throw error;
    }
    await remember({ kind: 'component', recordId: name, recordKey: name });
  });
}

export async function createJiraRecords(
  world: SampleWorld,
  plan: RecordPlan,
): Promise<CreatedWorld> {
  const { project, progress, remember } = plan;
  const resumed = isResumed(progress) && progress.issues.size > 0;
  await createMissingComponents(world, plan);
  const records = await createRecords(world, plan);
  if (!progress.linked) {
    await linkRecords(world, records);
    await remember({ kind: 'link', recordId: LINKS_DONE });
  }
  await moveRecords(records, resumed ? await currentCategories(project, records) : new Map());
  return { project, records };
}
