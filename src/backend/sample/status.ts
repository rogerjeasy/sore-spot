/**
 * The state of the two things "Start here" can build: the sample world, and the visitor's
 * own incident. Both are built by a job, so the screen reads their state from here.
 */
import { kvs } from '@forge/kvs';
import type { World } from '../../shared/domain';
import { sayReplayDates } from '../../shared/format';
import type { ReplayClock } from '../../shared/replay';
import type { DemoKind, DemoStatus, SampleWorldId } from '../../shared/views/start';
import { JiraError } from '../jira/client';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { inferReplayClock } from './legacyReplay';
import { sampleWorldOf } from './worlds';

const keyOf = (kind: DemoKind): string => `demo:${kind}`;
const ABSENT: DemoStatus = { state: 'absent' };
/** A job that has said nothing for this long has failed without saying so. */
const STALE_MS = 16 * 60 * 1000;

export async function readDemoStatus(kind: DemoKind): Promise<DemoStatus> {
  const status = (await kvs.get<DemoStatus>(keyOf(kind))) ?? ABSENT;
  const busy = status.state === 'loading' || status.state === 'removing';
  const stale = busy && Date.now() - new Date(status.since ?? 0).getTime() > STALE_MS;
  if (!stale) return status;
  return {
    ...status,
    state: 'failed',
    failedWhile: status.state === 'removing' ? 'removing' : 'loading',
    message: 'This took too long and was stopped. Try again.',
  };
}

export const writeDemoStatus = (kind: DemoKind, status: DemoStatus): Promise<void> =>
  kvs.set(keyOf(kind), { ...status, since: new Date().toISOString() });

const REMOVED = 'What was started has been removed. Try again.';

/** What the screen says about a failure. Jira's own reply stays in the log. */
export function describeFailure(error: unknown, afterwards = REMOVED): string {
  if (error instanceof JiraError) {
    return `Jira refused a request Sore Spot needs (status ${error.status}). ${afterwards}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** A load that failed keeps what it made, and says so: trying again picks up from there. */
export function describeLoadFailure(error: unknown, projectKey?: string): string {
  const kept = projectKey
    ? `What was made so far stays in Jira project ${projectKey}. Try again to pick up where it stopped.`
    : 'Try again.';
  if (error instanceof JiraError) return describeFailure(error, kept);
  const reason = error instanceof Error ? error.message : String(error);
  return `${reason.replace(/\.?$/, '.')} ${kept}`;
}

/** The sample world on the site now. A status written before there were two is Fernhill's. */
export async function loadedSampleWorld(): Promise<SampleWorldId | undefined> {
  const status = await readDemoStatus('sample');
  return status.state === 'absent' ? undefined : (status.world ?? 'fernhill');
}

/** Which sample world records of this world belong to: none for the site's own records. */
export const sampleWorldFor = (world: World): Promise<SampleWorldId | undefined> =>
  world === 'sample' ? loadedSampleWorld() : Promise.resolve(undefined);

/**
 * For a reading of one world's records: the loaded sample's replay clock, or none for the
 * site's own records. Dates the server puts into words during the reading follow it.
 */
export async function replayDatesFor(world: World): Promise<ReplayClock | undefined> {
  const clock = world === 'sample' ? await sampleClock() : undefined;
  sayReplayDates(clock);
  return clock;
}

/**
 * The loaded sample's clock: as stored, or, for a world loaded before it was stored, worked
 * out from its stored incidents and load time. Only a loaded world is read this way.
 */
async function sampleClock(): Promise<ReplayClock | undefined> {
  const status = await readDemoStatus('sample');
  if (status.replay || status.state !== 'ready') return status.replay;
  const story = sampleWorldOf(status.world);
  const stored = await listSoreSpots({ world: 'sample' });
  return inferReplayClock({
    storyToday: story.storyToday,
    storyDays: story.soreSpots.map((soreSpot) => soreSpot.occurredOn),
    storedDates: stored.map((soreSpot) => soreSpot.occurredAt),
    loadedAt: status.since,
  });
}
