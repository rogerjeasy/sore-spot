/** The team's rules (architecture, section 11.5), and what Sore Spot has learned of the site. */
import type { Audience } from './domain';

export type Switch = 'auto' | 'on' | 'off';

/** How a team marks one kind of linked work: by a label, by a link type, or both. */
export interface MarkingRule {
  labels: string[];
  linkTypes: string[];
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
  /** "auto": on when the site shows no deployment information. */
  testPipeline: Switch;
  scanMonths: number;
  scanCap: number;
  /** Files that say nothing, as glob patterns. They are left out of matching. */
  silentFiles: string[];
  /** Once a week, each follow-up under pressure tells its assignee and watchers its week. */
  weeklyDigest: boolean;
  /** Forge's model drafts a card's words for the owner to edit (decision Y3). */
  drafting: DraftingRules;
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
  followUpMarking: { labels: ['follow-up', 'incident-follow-up'], linkTypes: [] },
  fixMarking: { labels: ['incident-fix'], linkTypes: [] },
  declinedNames: ["Won't Do", "Won't Fix", 'Declined', 'Cancelled', 'Canceled'],
  priorityOrder: [],
  answerLevels: 2,
  confirmLevels: 2,
  handsOffLevels: 0,
  defaultAudience: 'auto',
  testPipeline: 'auto',
  scanMonths: 24,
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
};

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
}

/** The settings as the rules use them: the team's choices over the site's own values. */
export interface EffectiveSettings extends TeamSettings {
  site: SiteState;
  testPipelineOn: boolean;
}
