/** "Start here": what was found on the site, the sample world, and the visitor's own incident. */
import type { FirstWeekFacts } from '../firstWeek';
import type { ReplayClock } from '../replay';
import type { SwitchedOffNote } from '../switchedOff';
import type { WorkItemRef } from './card';
import type { KnownFile } from './panel';
import type { RecurrenceView } from './recurrence';

export type DemoKind = 'sample' | 'own';
/** The sample worlds "Start here" can load, one at a time. */
export type SampleWorldId = 'wikimedia' | 'fernhill';
export type DemoState = 'absent' | 'loading' | 'ready' | 'removing' | 'failed';

export interface DemoStatus {
  state: DemoState;
  /** One line when something went wrong, or about what was built. */
  message?: string;
  /**
   * What was under way when it failed. A load that failed keeps what it made, and loading
   * again picks up where it stopped; a removal that failed is removed again.
   */
  failedWhile?: 'loading' | 'removing';
  since?: string;
  /** The Jira project that holds the records. */
  projectKey?: string;
  /** Which sample world this is. A sample status written before there were two is Fernhill. */
  world?: SampleWorldId;
  /** How far the loaded sample's story dates were moved, so screens say them as they were. */
  replay?: ReplayClock;
  /** What was built, so the next step can be offered with everything filled in. */
  records?: {
    incident?: WorkItemRef;
    followUp?: WorkItemRef;
    fix?: WorkItemRef;
    /** The change left for the visitor to check, and the file to check it against. */
    change?: WorkItemRef;
    /** A change whose answer was given by an agent and waits for a person to confirm. */
    awaiting?: WorkItemRef;
    path?: string;
    repository?: string;
    soreSpotId?: string;
    /** Ready-made changes to check with one click, each with what it shows. */
    examples?: CheckExample[];
  };
}

/** A change from the sample story, ready to check: a work item, the file it changes, and why. */
export interface CheckExample {
  /** Absent for a rehearsal: nothing is counted. */
  workItem?: WorkItemRef;
  path: string;
  repository: string;
  /** What this check shows, in one line. */
  note: string;
  /** What it shows once the sample's follow-up has shipped, when that changes it. */
  shippedNote?: string;
}

export interface ScanView {
  status: 'never' | 'running' | 'done' | 'failed';
  incidentsFound: number;
  withUnfinished: number;
  /** The age in days of the oldest unfinished linked work. */
  oldestDays?: number;
  capped: boolean;
  finishedAt?: string;
}

export interface ProjectOption {
  id: string;
  key: string;
  name: string;
}

/** How far a visitor has walked a path, read from the records, never from clicks. */
export interface LoopProgress {
  /** The sore spot was reviewed and is no longer proposed. */
  reviewed: boolean;
  /** A person answered a card. */
  answered: boolean;
  /** The follow-up shipped and the sore spot healed. */
  healed: boolean;
}

export interface StartView {
  scan: ScanView;
  /** Proposals of files waiting for this viewer, on incidents they may edit. */
  proposalsWaiting: number;
  /** The first week on this site: five steps, each done or not from the records. */
  firstWeek?: FirstWeekFacts;
  /** The site's incidents that keep coming back, read at the last scan. */
  recurrence?: RecurrenceView;
  sample: DemoStatus;
  own: DemoStatus;
  sampleProgress?: LoopProgress;
  ownProgress?: LoopProgress;
  /** Projects in which the visitor's own incident can be made. */
  projects: ProjectOption[];
  /** How this site marks a follow-up, for someone who makes the incident by hand. */
  marking: {
    incidentLabels: string[];
    incidentTypes: string[];
    followUpLabels: string[];
    followUpTypes: string[];
    fixLabels: string[];
  };
  testPipelineOn: boolean;
  /** What is switched off on this site, and what to do about each. */
  switchedOff: SwitchedOffNote[];
  siteUrl: string;
  /** Loading and removing the sample world make and trash a Jira project: a Jira admin only. */
  canManageSample: boolean;
  /** Reading the site again reads every incident as the app: a Jira admin only. */
  canScan: boolean;
}

export interface OwnIncidentInput {
  whatBroke: string;
  promised: string;
  service: string;
  projectId: string;
}

export interface CheckOptions {
  files: KnownFile[];
  /** Whether any file comes from the sample repository. */
  hasSample: boolean;
}
