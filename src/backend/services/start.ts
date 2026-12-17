/** "Start here": what was found on the site, the sample world, and the visitor's own incident. */
import { isBridgePaired } from './bridgePairing';
import { switchedOffNotes } from '../../shared/switchedOff';
import { ageInDays } from '../../core/pressure';
import type {
  CheckOptions,
  DemoKind,
  OwnIncidentInput,
  SampleWorldId,
  ScanView,
  StartView,
} from '../../shared/views/start';
import { listProjects } from '../jira/projects';
import { canCreateIn, canEdit, isJiraAdmin } from '../jira/viewerReader';
import { enqueue } from '../jobs/queue';
import type { Requester } from '../requester';
import { readDemoStatus, writeDemoStatus } from '../sample/status';
import { isSampleWorldId, SAMPLE_WORLDS } from '../sample/worlds';
import { ownProgress, sampleProgress } from './progress';
import { listEntriesOf } from '../store/catalogue/footprint';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { listKnownFiles } from '../store/support/records';
import { readSettings } from '../store/support/settings';
import { readableIds } from './readers';
import { scanSummary } from './siteScan';
import { readRecurrence } from './recurrence';
import { countProposals } from './proposals';
import { readFirstWeekRecords } from '../store/support/firstWeek';
import { UserError } from './workItems';

const MAX_TEXT = 200;

async function scanView(): Promise<ScanView> {
  const scan = await scanSummary();
  if (!scan) return { status: 'never', incidentsFound: 0, withUnfinished: 0, capped: false };
  return {
    status: scan.status,
    incidentsFound: scan.incidentsFound,
    withUnfinished: scan.withUnfinished,
    oldestDays: scan.oldestUnfinishedAt
      ? ageInDays(scan.oldestUnfinishedAt, new Date())
      : undefined,
    capped: scan.capped,
    finishedAt: scan.finishedAt,
  };
}

export async function readStart(): Promise<StartView> {
  const [
    scan,
    sample,
    own,
    settings,
    projects,
    pullRequestCheckPaired,
    recurrence,
    admin,
    waiting,
    records,
  ] = await Promise.all([
    scanView(),
    readDemoStatus('sample'),
    readDemoStatus('own'),
    readSettings(),
    listProjects('user').catch(() => []),
    isBridgePaired(),
    readRecurrence(),
    isJiraAdmin(),
    countProposals('real').catch(() => 0),
    readFirstWeekRecords().catch(() => undefined),
  ]);
  const [sampleSteps, ownSteps] = await Promise.all([sampleProgress(sample), ownProgress(own)]);
  return {
    scan,
    proposalsWaiting: waiting,
    firstWeek: records && {
      scan: { status: scan.status, incidentsFound: scan.incidentsFound },
      proposalsWaiting: waiting,
      paired: pullRequestCheckPaired,
      ...records,
    },
    recurrence,
    sample,
    own,
    sampleProgress: sampleSteps,
    ownProgress: ownSteps,
    projects,
    marking: {
      incidentLabels: settings.incidentLabels,
      incidentTypes: settings.incidentTypes,
      followUpLabels: settings.followUpMarking.labels,
      followUpTypes: settings.followUpMarking.workTypes,
      fixLabels: settings.fixMarking.labels,
    },
    testPipelineOn: settings.testPipelineOn,
    switchedOff: switchedOffNotes(settings, { pullRequestCheckPaired }),
    siteUrl: settings.site.baseUrl,
    // The same question the server asks again before anything is queued.
    canManageSample: admin,
    canScan: admin,
  };
}

async function requireIdle(kind: DemoKind, wanted: 'absent' | 'present'): Promise<void> {
  const { state, failedWhile } = await readDemoStatus(kind);
  if (state === 'loading' || state === 'removing')
    throw new UserError('This is already under way. It takes about a minute.');
  if (wanted === 'absent' && state === 'ready')
    throw new UserError('This is already here. Remove it first.');
  // A removal that stopped halfway is finished by removing again, never by loading over it.
  if (wanted === 'absent' && state === 'failed' && failedWhile === 'removing')
    throw new UserError('The sample world was only partly removed. Remove it again first.');
}

/**
 * The sample world makes and removes a whole Jira project, as the app. Only a Jira admin may
 * ask for that: the app's own rights must not become every viewer's.
 */
export async function requireJiraAdmin(what: string): Promise<void> {
  if (!(await isJiraAdmin())) throw new UserError(`${what} needs a Jira admin.`);
}

/**
 * A load that failed kept what it made, so loading again resumes it. The status starts with
 * no project key either way: the job sets one when it starts, which stops a second delivery.
 */
export async function requestSampleLoad(
  by: Requester,
  world: SampleWorldId = 'fernhill',
): Promise<void> {
  await requireJiraAdmin('Loading the sample world');
  if (!isSampleWorldId(world)) throw new UserError('There is no such sample world.');
  await requireIdle('sample', 'absent');
  await requireSameWorld(world);
  await writeDemoStatus('sample', { state: 'loading', world });
  await enqueue({ type: 'sample_load', by, world });
}

/** One world at a time: a load that stopped halfway is finished, or removed, before another. */
async function requireSameWorld(world: SampleWorldId): Promise<void> {
  const status = await readDemoStatus('sample');
  if (status.state !== 'failed') return;
  const stopped = status.world ?? 'fernhill';
  if (stopped !== world)
    throw new UserError(
      `${SAMPLE_WORLDS[stopped].project.name} stopped loading partway. Load it again to finish it, or remove it first.`,
    );
}

export async function requestSampleRemove(): Promise<void> {
  await requireJiraAdmin('Removing the sample world');
  await requireIdle('sample', 'present');
  await writeDemoStatus('sample', { state: 'removing' });
  await enqueue({ type: 'sample_remove', deleteRecords: true });
}

function validate(input: OwnIncidentInput): OwnIncidentInput {
  const clean = (text: string) => text.trim().slice(0, MAX_TEXT);
  const form = {
    ...input,
    whatBroke: clean(input.whatBroke),
    promised: clean(input.promised),
    service: clean(input.service),
  };
  if (!form.whatBroke) throw new UserError('Say what broke, in a few words.');
  if (!form.promised) throw new UserError('Say what the follow-up must do, in a few words.');
  if (!form.projectId) throw new UserError('Choose the project the records are made in.');
  return form;
}

/**
 * The records are made by the app, later, on a queue. So the viewer's own right to create work
 * in the chosen project is asked of Jira now, as the viewer: the app's rights are not theirs.
 */
export async function requestOwnIncident(input: OwnIncidentInput, by: Requester): Promise<void> {
  const form = validate(input);
  if (!(await canCreateIn(form.projectId)))
    throw new UserError('You cannot create work items in that project. Choose another.');
  await requireIdle('own', 'absent');
  await writeDemoStatus('own', { state: 'loading' });
  await enqueue({ type: 'own_incident', form, by });
}

/** Whoever may edit the incident that was made, or a Jira admin, may remove what was made. */
export async function requestOwnRemove(): Promise<void> {
  const { records } = await readDemoStatus('own');
  const incidentId = records?.incident?.id;
  const allowed = (incidentId && (await canEdit(incidentId))) || (await isJiraAdmin());
  if (!allowed) throw new UserError('Removing this incident needs the right to edit it.');
  await requireIdle('own', 'present');
  await writeDemoStatus('own', { state: 'removing' });
  await enqueue({ type: 'own_incident_remove' });
}

/**
 * The files a person can pick on "Check a change": the sample repository's, and the site's own
 * of incidents the viewer may open in Jira.
 */
export async function readCheckOptions(): Promise<CheckOptions> {
  const [sample, soreSpots] = await Promise.all([
    listKnownFiles('sample'),
    listSoreSpots({ world: 'real' }),
  ]);
  // A file's path and label belong to its incident's story: only for those who may open it.
  const readable = await readableIds(soreSpots);
  const entries = await listEntriesOf([...readable]);
  const own = entries
    .filter((entry) => entry.kind !== 'service' && entry.status === 'approved' && entry.path)
    .map((entry) => ({
      repository: entry.repository ?? '',
      path: entry.path as string,
      label: entry.label,
    }));
  const files = [
    ...sample.map(({ repository, path, label }) => ({ repository, path, label })),
    ...own,
  ];
  const distinct = new Map(files.map((file) => [`${file.repository}|${file.path}`, file]));
  return { files: [...distinct.values()], hasSample: sample.length > 0 };
}
