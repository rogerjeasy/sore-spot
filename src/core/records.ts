/**
 * How records are read (architecture, section 10.1): what is an incident, what is a
 * follow-up among linked work, and when a follow-up was closed without being done.
 * Atlassian has no object for a follow-up, so a team says once how it marks them.
 */
import type { StatusCategory, WorkRoleKind } from '../shared/domain';

export interface RecordFact {
  issueType?: string;
  labels: readonly string[];
  statusName: string;
  statusCategory: StatusCategory;
  resolution?: string;
}

export interface Marking {
  labels: readonly string[];
  linkTypes: readonly string[];
  workTypes?: readonly string[];
}

export interface RecordRules {
  incidentTypes: readonly string[];
  incidentLabels: readonly string[];
  followUpMarking: Marking;
  fixMarking: Marking;
  declinedNames: readonly string[];
}

const fold = (text: string): string => text.trim().toLowerCase();

function includesName(names: readonly string[], candidate: string | undefined): boolean {
  if (!candidate) return false;
  const wanted = fold(candidate);
  return names.some((name) => fold(name) === wanted);
}

const sharesAny = (names: readonly string[], candidates: readonly string[]): boolean =>
  candidates.some((candidate) => includesName(names, candidate));

export function isIncident(record: RecordFact, rules: RecordRules): boolean {
  return (
    includesName(rules.incidentTypes, record.issueType) ||
    sharesAny(rules.incidentLabels, record.labels)
  );
}

/** Closed as "won't do". Such a follow-up never counts, and the board shows it as declined. */
export function isDeclined(record: RecordFact, declinedNames: readonly string[]): boolean {
  if (record.statusCategory !== 'done') return false;
  return (
    includesName(declinedNames, record.resolution) || includesName(declinedNames, record.statusName)
  );
}

const isMarked = (marking: Marking, record: RecordFact, linkType: string): boolean =>
  sharesAny(marking.labels, record.labels) ||
  includesName(marking.linkTypes, linkType) ||
  includesName(marking.workTypes ?? [], record.issueType);

/**
 * Proposes what a linked work item is to an incident. The owner confirms at review.
 * Until the team has set its marking rule, every linked work item that is not done is
 * shown as a possible follow-up, and nothing is treated as one until a person says so.
 */
export function proposeRoleOf(
  record: RecordFact,
  linkType: string,
  rules: RecordRules,
): WorkRoleKind {
  if (isIncident(record, rules)) return 'other';
  if (isMarked(rules.fixMarking, record, linkType)) return 'fix';
  if (isMarked(rules.followUpMarking, record, linkType)) return 'follow_up';
  return record.statusCategory === 'done' ? 'other' : 'possible';
}
