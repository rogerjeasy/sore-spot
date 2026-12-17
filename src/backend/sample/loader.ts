/**
 * The sample world loader and remover (architecture, section 11). One button builds a
 * sample world, Wikimedia's public record replayed or the invented Fernhill Tickets, as real
 * Jira records and as rows marked "sample"; one removes it all. One world is loaded at a
 * time. Sample and real records never mix in a count.
 */
import type { CheckExample, DemoStatus, SampleWorldId } from '../../shared/views/start';
import type { ProjectRef } from '../jira/projects';
import { trashProject } from '../jira/projects';
import { enqueue } from '../jobs/queue';
import type { Requester } from '../requester';
import { forgetOwnIncidentIn } from '../services/ownIncident';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { forgetCreated, listCreated, rememberCreated, removeWorld } from '../store/support/records';
import type { LoadContext } from './catalogueLoader';
import { loadCatalogue, recordOf } from './catalogueLoader';
import { createStoryClock } from './dates';
import type { CreatedRecord, CreatedWorld } from './jiraRecords';
import { createJiraRecords, createProjectFor } from './jiraRecords';
import { loadLedger } from './ledgerLoader';
import type { MadeRecord } from './resume';
import { isResumed, progressOf, SAMPLE_BATCH } from './resume';
import { describeFailure, describeLoadFailure, readDemoStatus, writeDemoStatus } from './status';
import type { SampleWorld } from './types';
import { sampleWorldOf } from './worlds';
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
    return {
      workItem,
      path: example.path,
      repository: world.repository,
      note: example.note,
      ...(example.shippedNote ? { shippedNote: example.shippedNote } : {}),
    };
  });
}

const refOfRecord = (record: CreatedRecord) => ({
  id: record.id,
  key: record.key,
  title: record.issue.title,
});

export function readyStatus(context: LoadContext): DemoStatus {
  const { world, created } = context;
  const awaiting = world.agentAnswer ? recordOf(context, world.agentAnswer) : undefined;
  return {
    state: 'ready',
    world: world.id,
    projectKey: created.project.key,
    replay: context.clock.replay,
    records: {
      change: refOfRecord(recordOf(context, world.firstCheck.change)),
      awaiting: awaiting && refOfRecord(awaiting),
      followUp: refOfRecord(recordOf(context, world.firstHeal)),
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

const remember = (record: MadeRecord): Promise<boolean> =>
  rememberCreated({ origin: 'sample', batchId: SAMPLE_BATCH, ...record });

async function startProject(world: SampleWorld, by: Requester): Promise<ProjectRef> {
  const project = await createProjectFor(world, by);
  await remember({
    kind: 'project',
    recordId: project.id,
    recordKey: project.key,
    title: project.name,
  });
  return project;
}

/**
 * Builds the sample world, or finishes one an earlier load left half made. The Jira records
 * already made are kept and not made again. Sore Spot's own rows are written again in full,
 * so a resumed load never leaves half a sore spot behind.
 */
export async function loadSampleWorld(by: Requester, worldId?: SampleWorldId): Promise<void> {
  // A job may be delivered twice. Only the first delivery finds the world loading with no
  // project yet: it writes the project down at once, whether it makes it or resumes it.
  const status = await readDemoStatus('sample');
  if (status.state !== 'loading' || status.projectKey) return;
  const world = sampleWorldOf(worldId);
  let projectKey: string | undefined;
  try {
    const progress = progressOf(await listCreated('sample'), world.project.name);
    const project = progress.project ?? (await startProject(world, by));
    projectKey = project.key;
    await writeDemoStatus('sample', { state: 'loading', world: world.id, projectKey });
    const context = toContext(
      world,
      await createJiraRecords(world, { project, progress, remember }),
    );
    if (isResumed(progress)) await removeRows();
    await loadCatalogue(context);
    await loadLedger(context);
    await refreshJiraCopies(context);
    await writeDemoStatus('sample', readyStatus(context));
  } catch (error) {
    console.error('The sample world could not be loaded.', error);
    await writeDemoStatus('sample', {
      state: 'failed',
      failedWhile: 'loading',
      world: world.id,
      projectKey,
      message: describeLoadFailure(error, projectKey),
    });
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
    await writeDemoStatus('sample', {
      state: 'failed',
      failedWhile: 'removing',
      message: describeFailure(error, 'Remove it again to finish.'),
    });
  }
}
