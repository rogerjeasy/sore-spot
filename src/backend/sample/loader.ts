/**
 * The sample world loader and remover (architecture, section 11). One button builds
 * Fernhill Tickets as real Jira records and as rows marked "sample"; one removes it all.
 * Sample and real records never mix in a count.
 */
import type { CheckExample, DemoStatus } from '../../shared/views/start';
import type { ProjectRef } from '../jira/projects';
import { trashProject } from '../jira/projects';
import { enqueue } from '../jobs/queue';
import type { Requester } from '../requester';
import { forgetOwnIncidentIn } from '../services/ownIncident';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { forgetCreated, listCreated, rememberCreated, removeWorld } from '../store/support/records';
import type { LoadContext } from './catalogueLoader';
import { loadCatalogue, recordOf } from './catalogueLoader';
import { FERNHILL } from './data/fernhill';
import { createStoryClock } from './dates';
import type { CreatedWorld } from './jiraRecords';
import { createJiraRecords, createProjectFor } from './jiraRecords';
import { loadLedger } from './ledgerLoader';
import { describeFailure, readDemoStatus, writeDemoStatus } from './status';
import type { SampleWorld } from './types';

const BATCH = 'fernhill';
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Replaces each story key, such as PAY-311, with the key Jira gave that record. */
function createLocalizer(created: CreatedWorld): (text: string) => string {
  const keys = [...created.records.values()].map(
    (record) => [record.issue.storyKey, record.key] as const,
  );
  return (text) =>
    keys.reduce(
      (result, [storyKey, key]) =>
        result.replace(new RegExp(`\\b${escape(storyKey)}\\b`, 'g'), key),
      text,
    );
}

function toContext(world: SampleWorld, created: CreatedWorld): LoadContext {
  return {
    world,
    created,
    clock: createStoryClock(world.storyToday),
    soreSpotIds: new Map(),
    localize: createLocalizer(created),
  };
}

function examplesOf(context: LoadContext): CheckExample[] {
  const { world } = context;
  return world.checkExamples.map((example) => {
    const change = example.change ? recordOf(context, example.change) : undefined;
    const workItem = change && { id: change.id, key: change.key, title: change.issue.title };
    return { workItem, path: example.path, repository: world.repository, note: example.note };
  });
}

function readyStatus(context: LoadContext): DemoStatus {
  const { world, created } = context;
  const change = recordOf(context, world.firstCheck.change);
  const awaiting = recordOf(context, world.agentAnswer);
  const followUp = recordOf(context, world.firstHeal);
  return {
    state: 'ready',
    projectKey: created.project.key,
    records: {
      change: { id: change.id, key: change.key, title: change.issue.title },
      awaiting: { id: awaiting.id, key: awaiting.key, title: awaiting.issue.title },
      followUp: { id: followUp.id, key: followUp.key, title: followUp.issue.title },
      path: world.firstCheck.path,
      repository: world.repository,
      examples: examplesOf(context),
    },
  };
}

/** The copies Sore Spot keeps in Jira: the panel's flag and the two pressure fields. */
async function refreshJiraCopies(context: LoadContext): Promise<void> {
  const issueIds = [...context.created.records.values()].map((record) => record.id);
  const followUpIds = context.world.soreSpots.flatMap((soreSpot) =>
    soreSpot.roles
      .filter((role) => role.role !== 'fix')
      .map((role) => recordOf(context, role.ref).id),
  );
  await enqueue({ type: 'mark', issueIds });
  await enqueue({ type: 'fields', followUpIds: [...new Set(followUpIds)] });
}

async function removeRows(): Promise<void> {
  const soreSpots = await listSoreSpots({ world: 'sample' });
  await removeWorld(
    'sample',
    soreSpots.map((soreSpot) => soreSpot.id),
  );
}

async function undo(project: ProjectRef | undefined): Promise<void> {
  await removeRows();
  await forgetCreated('sample');
  if (project) await trashProject(project.id).catch(() => undefined);
}

export async function loadSampleWorld(by: Requester, world: SampleWorld = FERNHILL): Promise<void> {
  // A job may be delivered twice. Only the first delivery finds the world still loading.
  const status = await readDemoStatus('sample');
  if (status.state !== 'loading' || status.projectKey) return;
  let project: ProjectRef | undefined;
  try {
    project = await createProjectFor(world, by);
    await writeDemoStatus('sample', { state: 'loading', projectKey: project.key });
    await rememberCreated({
      origin: 'sample',
      batchId: BATCH,
      kind: 'project',
      recordId: project.id,
      recordKey: project.key,
    });
    const context = toContext(world, await createJiraRecords(world, project));
    await loadCatalogue(context);
    await loadLedger(context);
    await refreshJiraCopies(context);
    await writeDemoStatus('sample', readyStatus(context));
  } catch (error) {
    console.error('The sample world could not be loaded.', error);
    await undo(project);
    await writeDemoStatus('sample', { state: 'failed', message: describeFailure(error) });
  }
}

async function trash(project: { recordId: string; recordKey?: string }): Promise<void> {
  if (project.recordKey) await forgetOwnIncidentIn(project.recordKey);
  await trashProject(project.recordId);
}

/** Removes every sample row, and moves the sample project to Jira's trash. */
export async function removeSampleWorld(deleteRecords: boolean): Promise<void> {
  try {
    const projects = (await listCreated('sample')).filter((record) => record.kind === 'project');
    await removeRows();
    if (deleteRecords) for (const project of projects) await trash(project);
    await forgetCreated('sample');
    await writeDemoStatus('sample', { state: 'absent' });
  } catch (error) {
    console.error('The sample world could not be removed.', error);
    await writeDemoStatus('sample', { state: 'failed', message: describeFailure(error) });
  }
}
