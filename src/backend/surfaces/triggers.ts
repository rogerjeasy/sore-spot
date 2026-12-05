/**
 * Events and schedules. An event only says that something happened: the handler puts a
 * job on the queue, and the job reads every fact from Jira itself.
 */
import { setClock } from '../clock';
import { enqueue } from '../jobs/queue';
import { pulse } from '../services/pulse';
import { ensureSchema } from '../store/schema/migrate';
import { ensureReady } from './setup';

/** The fields whose change can alter what Sore Spot knows about a work item. */
const WATCHED = new Set([
  'status',
  'resolution',
  'labels',
  'component',
  'components',
  'issuetype',
  'priority',
  'assignee',
  'summary',
  'link',
  'security',
]);

interface IssueEvent {
  eventType?: string;
  issue?: { id?: string | number };
  changelog?: { items?: Array<{ field?: string; to?: string | null }> };
}

/** The account a work item was just assigned to, if this change assigned it. */
const newAssignee = (event: IssueEvent): string | undefined =>
  event.changelog?.items?.find((item) => item.field?.toLowerCase() === 'assignee')?.to ?? undefined;

function concernsSoreSpot(event: IssueEvent): boolean {
  const items = event.changelog?.items;
  if (!items) return true;
  // Site fields are named by the site: affected services, and the major-incident flag.
  return items.some(
    (item) =>
      WATCHED.has((item.field ?? '').toLowerCase()) || /service|major/i.test(item.field ?? ''),
  );
}

export async function onIssueEvent(event: IssueEvent): Promise<void> {
  const id = event.issue?.id;
  if (id === undefined || !concernsSoreSpot(event)) return;
  await enqueue({ type: 'refresh', workItemId: String(id) });
  const assignee = newAssignee(event);
  if (assignee)
    await enqueue({ type: 'agent_assigned', workItemId: String(id), accountId: assignee });
}

interface LinkEvent {
  issueLink?: { sourceIssueId?: string | number; destinationIssueId?: string | number };
}

/** A new link may be the one that ties a follow-up to its incident. Both ends are read again. */
export async function onLinkEvent(event: LinkEvent): Promise<void> {
  const ids = [event.issueLink?.sourceIssueId, event.issueLink?.destinationIssueId];
  for (const id of ids) {
    if (id !== undefined) await enqueue({ type: 'refresh', workItemId: String(id) });
  }
}

/** Installed or upgraded: tables, a look at the site, and a first read of its incidents. */
export async function onLifecycle(): Promise<void> {
  await enqueue({ type: 'migrate' });
}

/** Every five minutes: has Jira recorded a deployment for a finished follow-up? */
export async function onPulse(): Promise<void> {
  await ensureSchema();
  await setClock();
  await pulse();
}

/** Once a day: the pass that puts right whatever an event missed. */
export async function onDailySweep(): Promise<void> {
  await enqueue({ type: 'sweep' });
}

/** Once a week: the digest, when a Jira admin has switched it on. */
export async function onWeeklyDigest(): Promise<void> {
  await enqueue({ type: 'digest' });
}

/** Once an hour: makes sure the tables exist after an upgrade that sent no event. */
export async function onHourly(): Promise<void> {
  await ensureReady();
}
