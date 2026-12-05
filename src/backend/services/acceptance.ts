/**
 * Accepted and retired (architecture, sections 7.1 and 7.2): two decisions a named person
 * makes on the review page. Each is a decision in the ledger and a transition with it.
 *
 * Accepted: a follow-up was closed without being done, and someone accepts the risk until
 * a review date. On that date the pulse returns the sore spot to open.
 * Retired: the code the sore spot named is gone or rewritten. Retired is final.
 *
 * Either way, the work waiting for a follow-up that will now never ship is told so.
 */
import { needsAccessCheck } from '../../core/audience';
import { DAY_MS, isSilent } from '../../shared/domain';
import { formatDate, personName } from '../../shared/format';
import type { AcceptInput, RetireInput } from '../../shared/views/review';
import type { Requester } from '../requester';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { recordDecision } from '../store/ledger/decisions';
import { appendTransition } from '../store/ledger/transitions';
import { listWaitingFor } from '../store/ledger/waiting';
import type { SoreSpotWithState, TransitionRow, WaitingEntryRow } from '../store/rows';
import { readSettings } from '../store/support/settings';
import type { FollowUp } from './followUps';
import { loadFollowUps } from './followUps';
import { refreshJiraCopies, releaseEntry, SIGNATURE } from './healing';
import { toWorkItemRef } from './refs';
import type { AcceptanceTerms, RetirementTerms } from './acceptanceTerms';
import { isAcceptanceActive, readAcceptance } from './acceptanceTerms';
import { requireOwner } from './owner';
import { UserError } from './workItems';

/** An accepted risk is looked at again within a year. */
const MAX_ACCEPT_DAYS = 365;

/**
 * The comment lands on work items that people outside a limited audience may read, so a
 * limited sore spot's reason stays on its review page.
 */
const becauseOf = (soreSpot: SoreSpotWithState, reason: string): string =>
  needsAccessCheck(soreSpot.audience) ? '' : `: ${reason}`;

function requireReason(reason: string): string {
  const trimmed = reason.trim();
  if (!trimmed) throw new UserError('Say in one line why. The reason is kept with your name.');
  return trimmed;
}

/** A review date is a day after today and within a year. Kept as the end of that day, UTC. */
function reviewDateOf(day: string): string {
  const until = new Date(`${day}T23:59:59.000Z`);
  if (Number.isNaN(until.getTime())) throw new UserError('Choose the date to look again.');
  const days = (until.getTime() - Date.now()) / DAY_MS;
  if (days < 1) throw new UserError('Choose a review date after today.');
  if (days > MAX_ACCEPT_DAYS) throw new UserError('Choose a review date within a year.');
  return until.toISOString();
}

const declinedOf = (followUps: readonly FollowUp[]): FollowUp[] =>
  followUps.filter((followUp) => followUp.evaluation.verdict === 'declined');

/** A follow-up still named by another sore spot that speaks keeps its waiting list. */
async function freedFollowUps(
  soreSpotId: string,
  followUps: readonly FollowUp[],
): Promise<FollowUp[]> {
  const roles = await listRolesOfWorkItems(followUps.map((followUp) => followUp.item.id));
  const others = roles.filter((role) => role.soreSpotId !== soreSpotId);
  const open = await findSoreSpots([...new Set(others.map((role) => role.soreSpotId))]);
  const stillOpen = new Set(open.filter((s) => !isSilent(s.state)).map((s) => s.id));
  const held = new Set(
    others.filter((role) => stillOpen.has(role.soreSpotId)).map((role) => role.workItemId),
  );
  return followUps.filter((followUp) => !held.has(followUp.item.id));
}

async function releaseWaiting(
  soreSpot: SoreSpotWithState,
  followUps: readonly FollowUp[],
  transition: TransitionRow,
  lines: (followUp: FollowUp) => string[],
): Promise<void> {
  const freed = await freedFollowUps(soreSpot.id, followUps);
  const released: WaitingEntryRow[] = [];
  for (const followUp of freed) {
    const waiting = await listWaitingFor(followUp.item.id);
    for (const entry of waiting) {
      const release = {
        lines: lines(followUp),
        cause: `decide:${transition.id}`,
        ref: transition.id,
      };
      await releaseEntry(entry, release);
    }
    released.push(...waiting);
  }
  await refreshJiraCopies(freed, released);
}

async function decide(
  soreSpot: SoreSpotWithState,
  state: 'accepted' | 'retired',
  terms: AcceptanceTerms | RetirementTerms,
): Promise<TransitionRow> {
  const transition = await appendTransition({
    soreSpotId: soreSpot.id,
    state,
    cause: 'review',
    evidence: terms,
  });
  if (!transition) throw new UserError('Someone changed this sore spot just now. Reload it.');
  await recordDecision({
    soreSpotId: soreSpot.id,
    kind: state === 'accepted' ? 'accept_risk' : 'retire',
    byAccountId: terms.by.accountId,
    byName: terms.by.name,
    reason: terms.reason,
    detail: terms,
    world: soreSpot.world,
  });
  return transition;
}

/** A named person accepts the risk of a follow-up that was closed without being done. */
export async function acceptRisk(input: AcceptInput, by: Requester): Promise<AcceptanceTerms> {
  const reason = requireReason(input.reason);
  const until = reviewDateOf(input.until);
  const soreSpot = await requireOwner(input.soreSpotId);
  if (soreSpot.state !== 'open') throw new UserError('Only an open sore spot can be accepted.');
  const followUps = await loadFollowUps([soreSpot], await readSettings(), { fresh: true });
  const declined = declinedOf(followUps);
  if (declined.length === 0)
    throw new UserError(
      'A risk is accepted only for a follow-up that was closed without being done.',
    );
  const terms = { until, reason, by, followUps: declined.map(({ item }) => toWorkItemRef(item)) };
  const transition = await decide(soreSpot, 'accepted', terms);
  await releaseWaiting(soreSpot, declined, transition, (followUp) => [
    `${followUp.item.itemKey} was closed without being done. ${personName(by)} accepted the risk until ${formatDate(until)}${becauseOf(soreSpot, reason)}.`,
    'This work no longer waits for it. On that date the sore spot opens again.',
    SIGNATURE,
  ]);
  return terms;
}

/** A named person retires a sore spot whose code is gone or rewritten. */
export async function retireSoreSpot(input: RetireInput, by: Requester): Promise<RetirementTerms> {
  const reason = requireReason(input.reason);
  const soreSpot = await requireOwner(input.soreSpotId);
  if (soreSpot.state === 'healed' || soreSpot.state === 'retired')
    throw new UserError('A healed or retired sore spot is already silent.');
  const followUps = await loadFollowUps([soreSpot], await readSettings());
  const terms = { reason, by };
  const transition = await decide(soreSpot, 'retired', terms);
  await releaseWaiting(soreSpot, followUps, transition, (followUp) => [
    `${followUp.item.itemKey} will no longer be waited for: ${personName(by)} retired its sore spot${becauseOf(soreSpot, reason)}.`,
    'The code it named is gone or rewritten, so this work no longer waits.',
    SIGNATURE,
  ]);
  return terms;
}

/** The pulse's question: which accepted sore spots have reached their review date? */
export async function dueForReview(
  accepted: readonly SoreSpotWithState[],
): Promise<SoreSpotWithState[]> {
  const terms = await Promise.all(accepted.map((soreSpot) => readAcceptance(soreSpot.id)));
  return accepted.filter((_, index) => !isAcceptanceActive(terms[index]));
}
