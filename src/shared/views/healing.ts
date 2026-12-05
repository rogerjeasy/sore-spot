/**
 * What healing did, said once it has happened (description, section 7, step 9): which sore
 * spots healed, which work was told to go ahead, and which stopgaps can now go.
 */
import type { RelatedIncident, WorkItemRef } from './card';

/** A stopgap that was the only protection until its follow-up shipped, and now may go. */
export interface StopgapNote {
  soreSpotId: string;
  incident: RelatedIncident;
  stopgap: string;
  /** The cleanup work item, once a person has asked Sore Spot to open it. */
  cleanup?: WorkItemRef;
  /** The viewer may open the cleanup task: they may edit the incident, and none is open yet. */
  canOpen: boolean;
}

export interface HealingOutcome {
  /** Sore spots this follow-up healed, as far as the viewer may read them. */
  healed: RelatedIncident[];
  /** Sore spots it shares that are still open, because another follow-up is unfinished. */
  stillOpen: RelatedIncident[];
  /** Sore spots it belongs to that nobody has reviewed yet: they heal once approved. */
  notYetReviewed: RelatedIncident[];
  /** Work that waited for this follow-up and was told it can go ahead. */
  toldToGoAhead: WorkItemRef[];
  stopgaps: StopgapNote[];
}
