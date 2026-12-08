/** The sample world's real Jira records: one project, its components, work items and links. */
import type { StatusCategory } from '../../shared/domain';
import { ANSWER_WORD } from '../../shared/words';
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

/** A past change is finished, unless it is still waiting or has not answered. */
function statusOfPast(touch: SampleTouch): StatusCategory {
  return touch.answer && touch.answer.kind !== 'waiting' ? 'done' : 'in_progress';
}

/** A past change's description: the file it changed, and how it was answered. */
function pastStory(touch: SampleTouch): string {
  const changed = `A change to ${touch.place}, made while an incident's follow-up for that code was unfinished.`;
  if (!touch.answer) return `${changed} It has not been answered yet.`;
  return `${changed}\nWhen it was checked, it was answered “${ANSWER_WORD[touch.answer.kind]}”: ${touch.answer.line}`;
}

/** Every change that ran into a sore spot is a work item too, so every row can be opened. */
function pastIssues(world: SampleWorld): SampleIssue[] {
  return world.touches.flatMap((touch) => {
    if (!isPast(touch.change)) return [];
    const status = statusOfPast(touch);
    const { storyKey, title } = touch.change;
    const done = status === 'done' ? { doneOn: touch.on } : {};
    const description = pastStory(touch);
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
const describe = (issue: SampleIssue): string =>
  [
    issue.description ?? '',
    `Sample data for Sore Spot. Fernhill Tickets is an invented company; in its story this is ${issue.storyKey}.`,
  ]
    .filter(Boolean)
    .join('\n');

async function createRecords(
  world: SampleWorld,
  project: ProjectRef,
): Promise<Map<Ref, CreatedRecord>> {
  const issueTypeId = await findPlainIssueType(project.id);
  const issues = [...world.issues, ...pastIssues(world)];
  const created = await createIssues(
    issues.map((issue) => ({
      projectId: project.id,
      issueTypeId,
      title: issue.title,
      description: describe(issue),
      labels: issue.labels,
      components: issue.services,
      priorityName: issue.priority,
    })),
  );
  return new Map(
    issues.map((issue, index) => [issue.ref, { ...(created[index] as CreatedIssue), issue }]),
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

async function moveRecords(records: Map<Ref, CreatedRecord>): Promise<void> {
  const moving = [...records.values()].filter((record) => record.issue.status !== 'todo');
  await inBatches(moving, async (record) => {
    const moved = await moveToCategory(record.id, record.issue.status);
    if (!moved)
      throw new Error(`The sample work item ${record.key} could not be moved to its status.`);
  });
  // A declined follow-up shows the "accepted" decision. Where the site will not take the
  // resolution, the item stays plainly done and the rest of the story is unchanged.
  const declined = moving.filter((record) => record.issue.declined);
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

export async function createJiraRecords(
  world: SampleWorld,
  project: ProjectRef,
): Promise<CreatedWorld> {
  await inBatches(world.services, (name) => createComponent(project.key, name));
  const records = await createRecords(world, project);
  await linkRecords(world, records);
  await moveRecords(records);
  return { project, records };
}
