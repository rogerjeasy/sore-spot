/** What an unfinished follow-up is costing, counted (architecture, section 9.3). */
import type { AnswerKind, ActorKind, EvidenceState, World } from '../domain';
import type { PersonRef, RelatedIncident, WorkItemRef } from './card';
import type { HealingOutcome } from './healing';

export interface PressureCounts {
  /** Changes whose first touch on any of its sore spots fell in the window. */
  runInto: number;
  /** Of them, past commits read from git history by backfill. Absent means none. */
  fromHistory?: number;
  byPeople: number;
  byAgents: number;
  plansChanged: number;
  workWaiting: number;
  /** The number of open sore spots this follow-up would heal. */
  incidents: number;
}

/** Places counted by kind: a file includes a file where the same cause lives. */
export interface PlaceKinds {
  files: number;
  services: number;
  repositories: number;
}

/** How late a promise is, against the target from Atlassian's incident handbook. */
export interface TargetStatus {
  /** The target in weeks. */
  weeks: number;
  /** The week the promise is in now: day 0 to 6 is week 1. */
  week: number;
  /** Past the target: the promise is late. */
  past: boolean;
  /** Days past the target. Zero while within it. */
  overDays: number;
}

export interface WaitingItem extends WorkItemRef {
  since: string;
  /** Whole days it has waited. */
  ageDays: number;
  /** Waiting longer than the rule allows: listed with its age, so the team looks again. */
  stale: boolean;
  waitingFor: WorkItemRef;
  line?: string;
}

export interface FollowUpPressure extends PressureCounts {
  /**
   * Incidents of the same kind that came back after the follow-up was opened, as separate
   * days: incidents with the same title within 24 hours of each other count once.
   */
  cameBack: number;
  /** The same incidents, every one: "161 alerts with the same title". Absent on an older reading. */
  cameBackAlerts?: number;
  /**
   * Matched by title, and one title came more than 20 times in 30 days: it may be one alert
   * repeating, so it never leads a reason on its own.
   */
  cameBackAlertLike?: boolean;
  followUp: WorkItemRef;
  world: World;
  ageDays: number;
  /** Weeks open against the target. Says how late; never changes the rank. */
  target: TargetStatus;
  owner?: PersonRef;
  priorityName?: string;
  declined: boolean;
  proposedOnly: boolean;
  /** Places on its sore spots where a person must confirm an agent's answer. */
  agentsMustAskIn: number;
  /** The same places by kind, so they can be named: "5 files and 2 services". */
  agentsMustAskKinds?: PlaceKinds;
  rank: number;
  of: number;
  /** One line when the follow-up's label disagrees with its rank. Never changes the label. */
  labelCheck?: string;
  /**
   * The key of a higher-ranked follow-up whose incident has the same title, matched as repeats
   * are: its came-back days are counted there. Never changes the rank.
   */
  sameIncidentTitleAs?: string;
}

/** The pressure panel on a follow-up's own work item. */
export interface PressurePanel extends FollowUpPressure {
  /** One sentence: how it compares with the next follow-up, on the measure that separates them. */
  comparison?: string;
  waitingItems: WaitingItem[];
  sharedIncidents: RelatedIncident[];
  /** Searched in Jira as the viewer, so it may differ between viewers. Null when unknown. */
  plannedInPath: number | null;
  done: boolean;
  /** Done in Jira and not yet deployed to production: the pressure stays. */
  doneInJira: boolean;
  deployment: DeploymentStatus;
  /** Present once the follow-up counts: what shipping it changed. */
  outcome?: HealingOutcome;
}

export interface DeploymentStatus {
  /** "Record a production deployment" is offered. */
  canRecord: boolean;
  canRollBack: boolean;
  /** Evidence E4, the last resort: no deployment record can be written or read here. */
  canConfirm: boolean;
  /** Why the button is not offered, in one line. */
  reason?: string;
  latest?: { state: EvidenceState; line: string; at: string };
  /** In the sample world the button also moves the follow-up to done, and says so. */
  alsoMovesToDone: boolean;
  /** A sample or "Make your own incident" record: no real pipeline deploys it, on any site. */
  demo: boolean;
}

/** One row behind a pressure number. Changes and answers, never a list of people. */
export interface TouchRow {
  id: string;
  at: string;
  actorKind: ActorKind;
  workItem?: WorkItemRef;
  incidentKey: string;
  place: string;
  /** A past commit read from git history by backfill: it has no work item. */
  fromHistory?: boolean;
  answer?: { kind: AnswerKind; line: string; unconfirmed: boolean };
}
