/**
 * "Make your own incident": real records on the site from two lines of text. One incident,
 * one work item for the fix, one for the follow-up, and their links. From there everything
 * is the ordinary path: a sore spot is proposed, reviewed, checked against, and healed.
 */
import type { DemoStatus } from '../../shared/views/start';
import { createComponent, createIssues, findPlainIssueType, readProject } from '../jira/projects';
import type { CreatedIssue, NewIssue } from '../jira/writes';
import { deleteIssue, linkRelated, moveToCategory } from '../jira/writes';
import type { OwnIncidentForm } from '../jobs/queue';
import { OWN_LABEL } from '../keys';
import type { Requester } from '../requester';
import { describeFailure, readDemoStatus, writeDemoStatus } from '../sample/status';
import { findSoreSpotByIncident } from '../store/catalogue/soreSpots';
import {
  forgetCreated,
  listCreated,
  rememberCreated,
  removeSoreSpotRows,
} from '../store/support/records';
import { readSettings } from '../store/support/settings';
import { formSoreSpot } from './formation';

const BATCH = 'own-incident';
const MADE_BY =
  'Made by Sore Spot from "Make your own incident". Remove it from "Start here" in Sore Spot.';

interface Made {
  incident: CreatedIssue;
  fix: CreatedIssue;
  followUp: CreatedIssue;
}

/**
 * The three records, marked the way this site's settings recognise them. The incident is
 * its maker's, at the site's most severe priority, so that its card asks for an answer.
 * The follow-up is nobody's yet: that is the promise the board will show.
 */
async function toIssues(form: OwnIncidentForm, by: Requester): Promise<NewIssue[]> {
  const settings = await readSettings();
  const issueTypeId = await findPlainIssueType(form.projectId);
  const base = { projectId: form.projectId, issueTypeId, description: MADE_BY };
  const labelOf = (labels: readonly string[], fallback: string) => [
    labels[0] ?? fallback,
    OWN_LABEL,
  ];
  return [
    {
      ...base,
      title: form.whatBroke,
      labels: labelOf(settings.incidentLabels, 'incident'),
      priorityName: settings.priorityOrder[0],
      assigneeAccountId: by.accountId,
    },
    {
      ...base,
      title: `Fix: ${form.whatBroke}`,
      labels: labelOf(settings.fixMarking.labels, 'incident-fix'),
    },
    {
      ...base,
      title: form.promised,
      labels: labelOf(settings.followUpMarking.labels, 'follow-up'),
    },
  ];
}

/** A service is a Jira component. A project without components simply has none. */
async function ensureService(form: OwnIncidentForm): Promise<string[]> {
  const service = form.service.trim();
  if (!service) return [];
  const project = await readProject(form.projectId);
  // Creating a component that exists fails, and that is fine: it exists.
  await createComponent(project.key, service).catch(() => undefined);
  return [service];
}

/** What every project accepts: no service, no priority, nobody assigned. */
const plainest = ({ projectId, issueTypeId, title, description, labels }: NewIssue): NewIssue => ({
  projectId,
  issueTypeId,
  title,
  description,
  labels,
});

async function createRecords(form: OwnIncidentForm, by: Requester): Promise<Made> {
  const components = await ensureService(form);
  const issues = (await toIssues(form, by)).map((issue) => ({ ...issue, components }));
  // Some projects have no component or priority field, or cannot assign this person.
  const created = await createIssues(issues).catch(() => createIssues(issues.map(plainest)));
  const [incident, fix, followUp] = created as [CreatedIssue, CreatedIssue, CreatedIssue];
  return { incident, fix, followUp };
}

async function remember(made: Made): Promise<void> {
  for (const [title, issue] of Object.entries(made)) {
    await rememberCreated({
      origin: 'form',
      batchId: BATCH,
      kind: 'issue',
      recordId: issue.id,
      recordKey: issue.key,
      title,
    });
  }
}

/** The incident is resolved and its fix is done. The follow-up stays open: it is the promise. */
async function finishIncident(made: Made): Promise<void> {
  await linkRelated(made.incident.id, made.fix.id).catch(() => undefined);
  await linkRelated(made.incident.id, made.followUp.id).catch(() => undefined);
  const moved = await Promise.all([
    moveToCategory(made.incident.id, 'done'),
    moveToCategory(made.fix.id, 'done'),
  ]);
  if (!moved[0])
    throw new Error(`${made.incident.key} could not be moved to done in this project’s workflow.`);
}

function readyStatus(form: OwnIncidentForm, made: Made, soreSpotId?: string): DemoStatus {
  const ref = (issue: CreatedIssue, title: string) => ({ id: issue.id, key: issue.key, title });
  return {
    state: 'ready',
    records: {
      incident: ref(made.incident, form.whatBroke),
      fix: ref(made.fix, `Fix: ${form.whatBroke}`),
      followUp: ref(made.followUp, form.promised),
      soreSpotId,
    },
  };
}

/**
 * Runs on the queue, as the app. The viewer's own right to create work items in the project
 * was asked of Jira, as the viewer, before this job was queued (requestOwnIncident), and
 * the queue is fed only from there.
 */
export async function makeOwnIncident(form: OwnIncidentForm, by: Requester): Promise<void> {
  const status = await readDemoStatus('own');
  if (status.state !== 'loading' || status.records) return;
  let made: Made | undefined;
  try {
    made = await createRecords(form, by);
    await remember(made);
    await writeDemoStatus('own', { state: 'loading', records: {} });
    await finishIncident(made);
    const formed = await formSoreSpot(made.incident.id, { origin: 'form' });
    await writeDemoStatus('own', readyStatus(form, made, formed?.soreSpotId));
  } catch (error) {
    console.error('The incident could not be made.', error);
    await removeOwnRecords();
    await writeDemoStatus('own', { state: 'failed', message: describeFailure(error) });
  }
}

const ownIssues = async () =>
  (await listCreated('form')).filter((record) => record.kind === 'issue');

/** Sore Spot's own rows about the incident. Jira's records are left to the caller. */
async function removeOwnRows(ids: string[]): Promise<void> {
  for (const id of ids) {
    const soreSpot = await findSoreSpotByIncident(id);
    if (soreSpot) await removeSoreSpotRows(soreSpot.id, ids);
  }
  await forgetCreated('form');
}

async function removeOwnRecords(): Promise<void> {
  const ids = (await ownIssues()).map((record) => record.recordId);
  for (const id of ids) await deleteIssue(id);
  await removeOwnRows(ids);
}

/**
 * An incident made inside a project that is about to go to Jira's trash goes with it:
 * its work items travel with the project, so only Sore Spot's own rows are removed here.
 */
export async function forgetOwnIncidentIn(projectKey: string): Promise<void> {
  const issues = await ownIssues();
  const inProject = issues.some((record) => record.recordKey?.startsWith(`${projectKey}-`));
  if (!inProject) return;
  await removeOwnRows(issues.map((record) => record.recordId));
  await writeDemoStatus('own', { state: 'absent' });
}

/** One button removes it all: the three records, their links, and the sore spot. */
export async function removeOwnIncident(): Promise<void> {
  try {
    await removeOwnRecords();
    await writeDemoStatus('own', { state: 'absent' });
  } catch (error) {
    console.error('The incident could not be removed.', error);
    await writeDemoStatus('own', { state: 'failed', message: describeFailure(error) });
  }
}
