/** What an accepted or retired sore spot holds: the terms a named person decided. */
import type { WorkItemRef } from '../../shared/views/card';
import type { DecidedView } from '../../shared/views/review';
import type { Requester } from '../requester';
import type { SoreSpotWithState } from '../store/rows';
import { latestTransition } from '../store/ledger/transitions';
import { toPerson } from './refs';

export interface AcceptanceTerms {
  until: string;
  reason: string;
  by: Requester;
  followUps: WorkItemRef[];
}

export interface RetirementTerms {
  reason: string;
  by: Requester;
}

/** The terms an accepted sore spot holds, read from the transition that accepted it. */
export async function readAcceptance(soreSpotId: string): Promise<AcceptanceTerms | undefined> {
  const transition = await latestTransition(soreSpotId);
  return transition?.state === 'accepted' ? (transition.evidence as AcceptanceTerms) : undefined;
}

/** True while an accepted sore spot's review date has not been reached. */
export const isAcceptanceActive = (terms: AcceptanceTerms | undefined, now = Date.now()): boolean =>
  terms !== undefined && new Date(terms.until).getTime() > now;

/** The terms behind an accepted or retired sore spot, as the review page shows them. */
export async function readDecided(soreSpot: SoreSpotWithState): Promise<DecidedView | undefined> {
  if (soreSpot.state !== 'accepted' && soreSpot.state !== 'retired') return undefined;
  const transition = await latestTransition(soreSpot.id);
  if (transition?.state !== soreSpot.state) return undefined;
  const terms = transition.evidence as Partial<AcceptanceTerms>;
  return {
    state: soreSpot.state,
    by: toPerson(terms.by?.accountId, terms.by?.name),
    reason: terms.reason ?? '',
    until: terms.until,
    followUps: terms.followUps,
  };
}
