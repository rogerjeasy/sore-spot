/** The shape of a sample world. Every record of one is labelled "Sample data" on screen. */
import type { SampleWorldId } from '../../shared/views/start';
import type {
  ActorKind,
  AnswerKind,
  Audience,
  CodeStatement,
  SoreSpotState,
  StatusCategory,
  WorkRoleKind,
} from '../../shared/domain';

/** The local name of a sample record, before Jira has given it a key. */
export type Ref = string;

export interface SampleIssue {
  ref: Ref;
  /** The key this record has in the written story, kept in its description. */
  storyKey: string;
  /** Its part of the story, as a Jira description: one paragraph per line. */
  description?: string;
  title: string;
  kind: 'incident' | 'work';
  labels?: string[];
  /** Components, which Sore Spot reads as the services a work item names. */
  services?: string[];
  priority?: string;
  status: StatusCategory;
  /** Story dates, as YYYY-MM-DD. The loader moves them so the story ends today. */
  createdOn: string;
  doneOn?: string;
  /** The person the work is assigned to, as a name. Sample people are not Jira accounts. */
  owner?: string;
  /** Closed without being done ("Won't Do"): the follow-up a named person may accept. */
  declined?: boolean;
}

export interface SampleRole {
  ref: Ref;
  role: WorkRoleKind;
  codeStatement?: CodeStatement;
  /** Loaded as a past production deployment. */
  deployedOn?: string;
  /** How that deployment is known, in plain words. Without it: "Sample data". */
  deployedHow?: string;
}

export interface SamplePlace {
  path: string;
  label: string;
}

export interface SampleRhyme extends SamplePlace {
  reason: string;
  watchFor: string;
  addedOn: string;
}

export interface SampleSoreSpot {
  incident: Ref;
  occurredOn: string;
  resolvedOn: string;
  owner: string;
  team: string;
  audience: Audience;
  state: SoreSpotState;
  proposedOn: string;
  openedOn?: string;
  healedOn?: string;
  words?: { whatHappened: string; watchFor: string };
  stopgap?: string;
  files: SamplePlace[];
  rhymes: SampleRhyme[];
  roles: SampleRole[];
}

/** A past change that has no Jira record of its own: only its key and title are kept. */
export interface PastChange {
  storyKey: string;
  title: string;
  /** A real change from a public record: its public page. It merged on the touch's day. */
  source?: string;
}

export interface SampleAnswer {
  kind: AnswerKind;
  line: string;
  by: string;
  /** For "waiting": the follow-up the work waits for. */
  waitsFor?: Ref;
  confirmedBy?: string;
}

export interface SampleTouch {
  change: Ref | PastChange;
  /** The incidents whose sore spots the change touched. */
  incidents: Ref[];
  /** A label for the person behind it. Only its hash is stored, as for real touches. */
  actor: string;
  actorKind: ActorKind;
  on: string;
  place: string;
  answer?: SampleAnswer;
}

export interface SampleWorld {
  id: SampleWorldId;
  project: { name: string; keys: string[]; description: string };
  repository: string;
  /**
   * The day the written story stops. The loader moves this day to today, and every other
   * day with it, so ages and 30-day counts are as they stood on this day.
   */
  storyToday: string;
  /** The last line of every Jira description: what this world is, and that it is sample data. */
  footer: (issue: SampleIssue) => string;
  services: string[];
  files: SamplePlace[];
  issues: SampleIssue[];
  soreSpots: SampleSoreSpot[];
  touches: SampleTouch[];
  /** The change left for the visitor to check: a file and a work item with no answer. */
  firstCheck: { change: Ref; path: string };
  /** Changes offered on "Check a change" with one click. No change means a rehearsal. */
  checkExamples: Array<{ change?: Ref; path: string; note: string; shippedNote?: string }>;
  /** The change where an agent's answer still waits for a person to confirm it, if any. */
  agentAnswer?: Ref;
  /** The follow-up whose deployment closes the three-minute loop. */
  firstHeal: Ref;
}
