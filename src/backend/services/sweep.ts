/**
 * The daily sweep: the pass that puts right whatever an event missed. It examines the
 * site again, re-evaluates every living sore spot and the recently healed ones from fresh
 * records, retries Jira writes that failed, and refreshes the copies Sore Spot keeps in
 * Jira (fields and marks).
 *
 * It runs under a time budget, as the site scan does: past it, the sore spots left go on in a
 * new job, in id order from where it stopped. Jira's copies are then handed to jobs of their
 * own, a few at a time, so no single job runs into the consumer's 900 seconds.
 */
import { detectSite } from '../jira/site';
import { chunks, workWithin } from '../jobs/budget';
import type { Job } from '../jobs/queue';
import { enqueue, enqueueAll } from '../jobs/queue';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItems, listFollowUpRoles, listRolesOf } from '../store/catalogue/workItems';
import { listPendingEffects } from '../store/ledger/effects';
import { listWaiting } from '../store/ledger/waiting';
import { readSettings, readSiteState, writeSiteState } from '../store/support/settings';
import { backfillIfJustFound, lookForPressureFields } from './fieldLookup';
import { settleSoreSpots } from './lifecycle';
import { healedToRecheck } from './sweepScope';

/** How long one sweep job evaluates sore spots before a new job goes on. */
export const SWEEP_BUDGET_MS = 600_000;
/** Sore spots evaluated between two looks at the clock. */
const SETTLE_BATCH = 10;
/** Work items per field or mark job. */
const COPIES_PER_JOB = 100;
/** Jobs per push to the queue. */
const JOBS_PER_PUSH = 50;

/**
 * Examines the site again, keeping the day Sore Spot was installed. A look that finds the
 * two pressure fields for the first time writes every follow-up's values.
 */
export async function refreshSite(): Promise<void> {
  const previous = await readSiteState();
  const next = await detectSite(previous);
  await writeSiteState(next);
  if (previous) await backfillIfJustFound(previous, next);
}

/** Every work item that should carry the panel's flag. */
async function markedIssueIds(): Promise<string[]> {
  const soreSpots = await listSoreSpots();
  const [roles, real, sample] = await Promise.all([
    listRolesOf(soreSpots.map((soreSpot) => soreSpot.id)),
    listWaiting('real'),
    listWaiting('sample'),
  ]);
  return [
    ...new Set([
      ...soreSpots.map((soreSpot) => soreSpot.incidentId),
      ...roles.map((role) => role.workItemId),
      ...[...real, ...sample].map((entry) => entry.workItemId),
    ]),
  ];
}

/**
 * Healed sore spots worth a fresh look: a missed Jira event (a follow-up reopened) still
 * reopens them. Bounded by sweepScope: recent healings, and older ones whose records moved.
 * The sample world's healings are part of its story, and no Jira event of theirs is missed.
 */
async function healedWorthALook(): Promise<string[]> {
  const healed = await listSoreSpots({ world: 'real', states: ['healed'] });
  if (healed.length === 0) return [];
  const roles = await listRolesOf(healed.map((soreSpot) => soreSpot.id));
  const followUps = roles.filter((role) => role.role === 'follow_up');
  const items = await findWorkItems([...new Set(followUps.map((role) => role.workItemId))]);
  return healedToRecheck(healed, roles, items, new Date());
}

/** Every sore spot to evaluate today, in id order, after the one a previous job stopped at. */
async function toSettle(after: string | undefined): Promise<string[]> {
  const living = await listSoreSpots({ states: ['open', 'proposed', 'accepted'] });
  const ids = [
    ...new Set([...living.map((soreSpot) => soreSpot.id), ...(await healedWorthALook())]),
  ];
  return ids.sort().filter((id) => after === undefined || id > after);
}

/** Failed Jira writes, the two pressure fields and the panel's flag: each in jobs of their own. */
async function handOnCopies(): Promise<void> {
  const [pending, roles, marked, fieldsKnown] = await Promise.all([
    listPendingEffects(),
    listFollowUpRoles(),
    markedIssueIds(),
    lookForPressureFields(),
  ]);
  // The 30-day window moves even on days when nothing else happens.
  const followUpIds = fieldsKnown ? [...new Set(roles.map((role) => role.workItemId))] : [];
  const jobs: Job[] = [
    ...pending.map((effect): Job => ({ type: 'effect', effectId: effect.id })),
    ...chunks(followUpIds, COPIES_PER_JOB).map((ids): Job => ({
      type: 'fields',
      followUpIds: ids,
    })),
    ...chunks(marked, COPIES_PER_JOB).map((ids): Job => ({ type: 'mark', issueIds: ids })),
  ];
  for (const group of chunks(jobs, JOBS_PER_PUSH)) await enqueueAll(group);
}

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Evaluates sore spots until the budget runs out; returns where it stopped, if it did. */
async function settleWithin(after: string | undefined): Promise<string | undefined> {
  const settings = await readSettings();
  return workWithin(
    await toSettle(after),
    (batch) => settleSoreSpots(batch, { cause: 'lifecycle', settings, keepGoing: true }),
    { batch: SETTLE_BATCH, budgetMs: SWEEP_BUDGET_MS },
  );
}

/**
 * The sweep, or its next part: `after` is the last sore spot an earlier job evaluated. Whatever
 * fails is logged and the rest goes on: a sore spot that cannot be settled stops neither the
 * others nor the retries of Jira's writes, fields and marks.
 */
export async function sweep(after?: string): Promise<void> {
  if (after === undefined)
    await refreshSite().catch((error: unknown) => {
      console.error(`sweep: the site could not be examined: ${reasonOf(error)}`);
    });
  let stoppedAt: string | undefined;
  try {
    stoppedAt = await settleWithin(after);
  } catch (error) {
    console.error(`sweep: settling stopped: ${reasonOf(error)}`);
  }
  if (stoppedAt !== undefined) return enqueue({ type: 'sweep', after: stoppedAt });
  await handOnCopies();
}
