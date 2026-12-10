/**
 * The site scan (architecture, section 10.3): on the day Sore Spot is installed it reads
 * the incidents the site already holds and says what it found. Each incident with
 * unfinished linked work becomes a proposed sore spot; the rest arrive healed, as history.
 */
import { refreshSite } from './sweep';
import type { EffectiveSettings } from '../../shared/settings';
import { JiraError } from '../jira/client';
import { jqlList, searchIssues } from '../jira/issues';
import { isJiraAdmin } from '../jira/viewerReader';
import { UserError } from './workItems';
import { enqueue } from '../jobs/queue';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import {
  latestScan,
  listEmptyScanned,
  removeSoreSpotRows,
  startScan,
  updateScan,
} from '../store/support/records';
import type { ScanProgress } from '../store/support/records';
import { readSettings } from '../store/support/settings';
import { loadFollowUps, isUnfinished } from './followUps';
import { formSoreSpot } from './formation';
import { measureRecurrence } from './recurrence';

const WEEKS_PER_MONTH = 4.35;

/** Resolved incidents of the last months, however the site keeps its incidents. */
export function incidentJql(settings: EffectiveSettings, linkedOnly = true): string {
  const kinds = [
    settings.incidentTypes.length ? `issuetype in (${jqlList(settings.incidentTypes)})` : '',
    settings.incidentLabels.length ? `labels in (${jqlList(settings.incidentLabels)})` : '',
  ].filter(Boolean);
  const weeks = Math.ceil(settings.scanMonths * WEEKS_PER_MONTH);
  // For sore spots, only incidents with linked work: one without promised nothing to heal.
  const linked = linkedOnly ? ' AND issueLinkType is not EMPTY' : '';
  return `(${kinds.join(' OR ')}) AND statusCategory = Done AND resolved >= -${weeks}w${linked} ORDER BY resolved DESC`;
}

/**
 * Jira rejects a search that names a work type the site does not have. Each kind of
 * incident is therefore searched on its own, and a kind the site lacks finds nothing.
 */
/** One search per kind of incident: Jira rejects a search naming a type the site lacks. */
export function incidentSearches(settings: EffectiveSettings, linkedOnly = true): string[] {
  const single = (change: Partial<EffectiveSettings>) =>
    incidentJql({ ...settings, ...change }, linkedOnly);
  return [
    ...settings.incidentTypes.map((type) => single({ incidentTypes: [type], incidentLabels: [] })),
    ...(settings.incidentLabels.length ? [single({ incidentTypes: [] })] : []),
  ];
}

async function findIncidentIds(settings: EffectiveSettings): Promise<string[]> {
  const searches = incidentSearches(settings);
  const found = new Set<string>();
  for (const jql of searches) {
    try {
      const issues = await searchIssues(jql, { as: 'app', limit: settings.scanCap + 1 });
      for (const issue of issues) found.add(issue.id);
    } catch (error) {
      // Jira answers 400 for a work type or label this site does not have: nothing to find.
      // Anything else (throttled, down) must not pass for "the site has no incidents".
      if (!(error instanceof JiraError && error.status === 400)) throw error;
    }
  }
  return [...found];
}

/** What the scan found among the site's own incidents. Sample data is never counted here. */
async function summarize(): Promise<ScanProgress> {
  const settings = await readSettings();
  const soreSpots = await listSoreSpots({ world: 'real' });
  const waiting = soreSpots.filter((soreSpot) => soreSpot.state !== 'healed');
  const unfinished = (await loadFollowUps(waiting, settings)).filter(isUnfinished);
  const withUnfinished = new Set(unfinished.map((followUp) => followUp.soreSpotId)).size;
  const oldest = unfinished.map((followUp) => followUp.item.createdAt).sort()[0];
  return { incidentsFound: soreSpots.length, withUnfinished, oldestUnfinishedAt: oldest };
}

/** One incident that cannot be read now does not stop the scan; the sweep comes back to it. */
async function formOne(incidentId: string, settings: EffectiveSettings): Promise<void> {
  try {
    await formSoreSpot(incidentId, { origin: 'scan', settings });
  } catch (error) {
    console.warn(
      `scan: incident ${incidentId} skipped`,
      error instanceof Error ? error.message : error,
    );
  }
}

/** An earlier scan kept incidents that promised nothing. They go, so history stays honest. */
async function pruneEmptyScanned(): Promise<void> {
  for (const { id } of await listEmptyScanned()) await removeSoreSpotRows(id, []);
}

/**
 * How long one job forms sore spots before it hands the rest to a new job. Well inside the
 * consumer's 900 seconds, so a large site is read whole instead of timing out halfway.
 */
export const SCAN_BUDGET_MS = 600_000;

/** Forms from `from` on, and says where the next job must start, if one is needed. */
async function formFrom(
  incidentIds: readonly string[],
  from: number,
  settings: EffectiveSettings,
): Promise<number | undefined> {
  const started = Date.now();
  for (let index = from; index < incidentIds.length; index += 1) {
    if (Date.now() - started > SCAN_BUDGET_MS) return index;
    await formOne(incidentIds[index] as string, settings);
  }
  return undefined;
}

export async function runScan(scanId: string, from = 0): Promise<void> {
  // Reading the site again starts with a fresh look at its fields, pipelines and code hosts.
  if (from === 0) await refreshSite();
  const settings = await readSettings();
  try {
    if (from === 0) await pruneEmptyScanned();
    const incidentIds = await findIncidentIds(settings);
    const capped = incidentIds.length > settings.scanCap;
    const next = await formFrom(incidentIds.slice(0, settings.scanCap), from, settings);
    if (next !== undefined) {
      await enqueue({ type: 'scan', scanId, from: next });
      return;
    }
    await measureRecurrence(incidentSearches(settings, false), settings);
    await updateScan(scanId, { ...(await summarize()), capped, status: 'done' });
  } catch (error) {
    console.error('site scan failed', error);
    await updateScan(scanId, { status: 'failed' });
  }
}

/** Starts a scan, unless one is running already. */
export async function requestScan(requestedBy?: string): Promise<void> {
  const latest = await latestScan();
  const STALE_MS = 20 * 60 * 1000;
  const running =
    latest?.status === 'running' && Date.now() - new Date(latest.startedAt).getTime() < STALE_MS;
  if (running) return;
  const scan = await startScan(requestedBy);
  await enqueue({ type: 'scan', scanId: scan.id });
}

/**
 * A scan asked for from a screen. It reads every incident on the site as the app, so only a
 * Jira admin may start one. Install and readiness start theirs without a viewer.
 */
export async function requestScanByViewer(accountId?: string): Promise<void> {
  if (!(await isJiraAdmin())) throw new UserError('Reading the site again needs a Jira admin.');
  await requestScan(accountId);
}

/** The latest scan, with its counts brought up to date. */
export async function scanSummary() {
  const latest = await latestScan();
  if (!latest || latest.status !== 'done') return latest;
  return { ...latest, ...(await summarize()) };
}
