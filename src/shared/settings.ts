/** The team's rules (architecture, section 11.5), and what Sore Spot has learned of the site. */
import type { Audience } from './domain';

export type Switch = 'auto' | 'on' | 'off';

/** How a team marks one kind of linked work: by a label, a link type or a work type. */
export interface MarkingRule {
  labels: string[];
  linkTypes: string[];
  /** Work types that are this kind of work wherever they are linked, such as a Problem. */
  workTypes: string[];
}

export interface TeamSettings {
  /** Work types that are incidents. */
  incidentTypes: string[];
  /** Labels that mark an incident on a site that keeps incidents as ordinary work items. */
  incidentLabels: string[];
  followUpMarking: MarkingRule;
  fixMarking: MarkingRule;
  /** Resolutions and statuses that mean "closed without being done". */
  declinedNames: string[];
  /** The order of priorities as severity, most severe first. Empty means the site's own order. */
  priorityOrder: string[];
  /** An answer is asked for at this many of the most severe levels. */
  answerLevels: number;
  /** A person must confirm an agent's answer at this many of the most severe levels. */
  confirmLevels: number;
  /** An agent must hand the work to a person at this many of the most severe levels. */
  handsOffLevels: number;
  /** "auto": shared, unless the incident carries a security level. */
  defaultAudience: Audience | 'auto';
  /**
   * Recording a production deployment by hand. "auto" (and "off"): only on sample data and
   * the records Sore Spot made itself, so a customer's real deployment records stay the
   * pipeline's. "on": on this site's own follow-ups too, where a Jira admin chose it.
   */
  testPipeline: Switch;
  scanMonths: number;
  scanCap: number;
  /** Files that say nothing, as glob patterns. They are left out of matching. */
  silentFiles: string[];
  /** Once a week, each follow-up under pressure tells its assignee and watchers its week. */
  weeklyDigest: boolean;
  /** Forge's model drafts a card's words for the owner to edit (decision Y3). */
  drafting: DraftingRules;
  /**
   * The target for a follow-up, in weeks. Atlassian's incident handbook gives "priority
   * actions" an SLO of 4 or 8 weeks: here the levels that ask for an answer get the first.
   */
  targetWeeks: TargetWeeks;
  /** The proof, renames, and accepted or retired: off the everyday path unless on. */
  extras: boolean;
  /**
   * A repository's own pairing may report a deployment that heals a sore spot whose places
   * name no repository. Off: only a sore spot naming that repository, so one paired repository
   * cannot heal another's. The site-wide secret is not bound by it.
   */
  unnamedRepositoryReports: boolean;
}

export interface TargetWeeks {
  /** For follow-ups of incidents at the levels that ask for an answer. */
  severe: number;
  other: number;
}

export interface DraftingRules {
  on: boolean;
  /** At most this many drafts per sore spot: the cap that bounds the cost. */
  perSoreSpot: number;
  /** Which kind of model: the newest active one of this class is used. */
  modelClass: 'haiku' | 'sonnet';
}

export const DEFAULT_SETTINGS: TeamSettings = {
  incidentTypes: ['[System] Incident', 'Incident'],
  incidentLabels: ['incident'],
  // Jira Service Management's own path: an incident is caused by a Problem, and the Problem
  // is where the root cause is fixed. So a linked Problem is a follow-up on any JSM site.
  followUpMarking: {
    labels: ['follow-up', 'incident-follow-up'],
    linkTypes: [],
    workTypes: ['[System] Problem', 'Problem'],
  },
  fixMarking: { labels: ['incident-fix'], linkTypes: [], workTypes: [] },
  declinedNames: ["Won't Do", "Won't Fix", 'Declined', 'Cancelled', 'Canceled'],
  priorityOrder: [],
  answerLevels: 2,
  confirmLevels: 2,
  handsOffLevels: 0,
  defaultAudience: 'auto',
  testPipeline: 'auto',
  scanMonths: 60,
  scanCap: 500,
  silentFiles: [
    '**/package-lock.json',
    '**/yarn.lock',
    '**/pnpm-lock.yaml',
    '**/Cargo.lock',
    '**/poetry.lock',
    '**/go.sum',
    '**/*.min.js',
    '**/*.map',
    '**/dist/**',
    '**/build/**',
    '**/*.generated.*',
    '**/__snapshots__/**',
  ],
  weeklyDigest: false,
  drafting: { on: true, perSoreSpot: 3, modelClass: 'haiku' },
  targetWeeks: { severe: 4, other: 8 },
  extras: false,
  unnamedRepositoryReports: false,
};

/** Where the default target comes from, cited on the Settings page. */
export const TARGET_SOURCE =
  'Atlassian’s incident handbook: priority actions have an SLO of 4 or 8 weeks.';

/** The two pressure fields, as Jira knows them on this site. */
export interface PressureFieldIds {
  runInto?: string;
  workWaiting?: string;
}

/** What Sore Spot has detected about the site it is installed on. */
export interface SiteState {
  installedAt: string;
  /** The site's address, for links to work items. */
  baseUrl: string;
  /** The site's own time zone, for dates written in the background. */
  timeZone?: string;
  /** The site's own order of priorities, most severe first. */
  priorityOrder: string[];
  /** A code host reports commits to Jira. */
  hasCodeHost: boolean;
  /** A pipeline reports deployments to Jira. */
  hasDeploymentInfo: boolean;
  pressureFields: PressureFieldIds;
  /** The custom field that holds an incident's affected services, when the site has one. */
  affectedServicesField?: string;
  /** Jira Service Management's "Major incident" field, when the site has one. */
  majorIncidentField?: string;
  detectedAt: string;
  /** The last look for the two pressure fields, while one of them was still missing. */
  fieldsLookedAt?: string;
}

/** The settings as the rules use them: the team's choices over the site's own values. */
export interface EffectiveSettings extends TeamSettings {
  site: SiteState;
  testPipelineOn: boolean;
}

/**
 * Whether a person may record a deployment by hand on this site's own follow-ups. Never by
 * default: it writes into Jira's real deployment records, beside a real pipeline's.
 */
export const isTestPipelineOn = (team: Pick<TeamSettings, 'testPipeline'>): boolean =>
  team.testPipeline === 'on';
