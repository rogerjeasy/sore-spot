/** The panel on a Jira work item. It appears only where something applies. */
import type { SoreSpotState, World } from '../domain';
import type { CheckResult, WorkItemRef } from './card';
import type { PressurePanel, WaitingItem } from './pressure';

/** Shown when the work item is itself an incident that left a sore spot. */
export interface IncidentPanel {
  soreSpotId: string;
  state: SoreSpotState;
  stateAt: string;
  world: World;
  unfinished: number;
  /** One line that says what healed it, on a healed sore spot. */
  healedLine?: string;
  canReview: boolean;
}

export interface KnownFile {
  repository: string;
  path: string;
  label?: string;
}

/** The quiet mark on a proof: this work shows that an incident's cure works. */
export interface ProofNote {
  soreSpotId: string;
  incident: WorkItemRef;
  state: SoreSpotState;
}

export interface PanelView {
  workItem: WorkItemRef;
  /** Sore spots whose cure this work item proves. Kept after healing. */
  proofs: ProofNote[];
  incident?: IncidentPanel;
  /** Present when the work item is a follow-up. */
  pressure?: PressurePanel;
  /** The sore spots this work item's own change touches. */
  check: CheckResult;
  /** What this work item is waiting for. */
  waiting: WaitingItem[];
  /** Follow-ups it waited for that shipped and let it go: said quietly, so the wait is not lost. */
  wasWaiting?: WasWaitingItem[];
}

/** Only what the panel says: the follow-up's key, and the day it shipped. No title. */
export interface WasWaitingItem {
  followUp: { id: string; key: string };
  shippedAt: string;
}
