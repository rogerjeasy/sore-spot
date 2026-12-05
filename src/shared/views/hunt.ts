/** The hunt, as the review page shows it and as an agent receives it. */
import type { PersonRef } from './card';

export type HuntState = 'open' | 'taken' | 'reported' | 'closed';

export interface HuntView {
  id: string;
  status: HuntState;
  requestedBy?: PersonRef;
  requestedAt: string;
  takenAt?: string;
  reportedAt?: string;
  /** How many places the agent proposed. They are in the review's places, waiting. */
  proposed: number;
}

/**
 * What an agent is told to search for. It holds the cause and its signs in code, never the
 * incident's story: "a hunt sees code, not incidents".
 */
export interface HuntBrief {
  huntId: string;
  cause: string;
  signs: string[];
  repositories: string[];
  services: string[];
  /** Places a person approved. Unapproved ones are filtered on the server, never relayed. */
  known: string[];
  world: 'real' | 'sample';
}
