/** Jira's work item JSON, reduced to the facts Sore Spot's rules use. */
import type { StatusCategory } from '../../shared/domain';

export interface PersonFact {
  accountId: string;
  name: string;
}

export interface LinkedIssueFact {
  linkId: string;
  linkType: string;
  /** The phrase as read from this work item, such as "is blocked by". */
  phrase: string;
  issue: IssueSummary;
}

export interface IssueSummary {
  id: string;
  key: string;
  title: string;
  issueType?: string;
  statusName: string;
  statusCategory: StatusCategory;
  priorityName?: string;
}

export interface IssueFacts extends IssueSummary {
  projectKey: string;
  projectId: string;
  projectName: string;
  resolution?: string;
  resolvedAt?: string;
  createdAt: string;
  assignee?: PersonFact;
  reporter?: PersonFact;
  labels: string[];
  components: string[];
  /** The services this work item names: its components and its affected services. */
  services: string[];
  links: LinkedIssueFact[];
  hasSecurityLevel: boolean;
  /** Marked a major incident in Jira Service Management: ranked above every priority. */
  isMajor: boolean;
}

/** The ids of the site's own fields that a read adds, when the site has them. */
export interface SiteFieldIds {
  affectedServices?: string;
  majorIncident?: string;
}

/** The field is empty unless the incident is marked major. */
const isMarkedMajor = (value: unknown): boolean => {
  if (value === null || value === undefined || value === false) return false;
  const text = asText(value) ?? asText(asJson(value).value);
  return text === undefined ? true : text.trim() !== '' && !/^not/i.test(text);
};

/** The fields every read asks for. An affected-services field is added when the site has one. */
export const ISSUE_FIELDS = [
  'summary',
  'status',
  'resolution',
  'resolutiondate',
  'priority',
  'assignee',
  'reporter',
  'labels',
  'components',
  'issuelinks',
  'issuetype',
  'project',
  'created',
  'security',
] as const;

type Json = Record<string, unknown>;
const asJson = (value: unknown): Json =>
  value && typeof value === 'object' ? (value as Json) : {};
const asText = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const CATEGORY: Record<string, StatusCategory> = {
  new: 'todo',
  indeterminate: 'in_progress',
  done: 'done',
};

function toIsoTime(value: unknown): string | undefined {
  const text = asText(value);
  if (!text) return undefined;
  const time = new Date(text);
  return Number.isNaN(time.getTime()) ? undefined : time.toISOString();
}

function toPerson(value: unknown): PersonFact | undefined {
  const person = asJson(value);
  const accountId = asText(person.accountId);
  return accountId ? { accountId, name: asText(person.displayName) ?? '' } : undefined;
}

export function toIssueSummary(raw: unknown): IssueSummary {
  const issue = asJson(raw);
  const fields = asJson(issue.fields);
  const status = asJson(fields.status);
  const categoryKey = asText(asJson(status.statusCategory).key) ?? 'new';
  return {
    id: String(issue.id ?? ''),
    key: asText(issue.key) ?? '',
    title: asText(fields.summary) ?? '',
    issueType: asText(asJson(fields.issuetype).name),
    statusName: asText(status.name) ?? '',
    statusCategory: CATEGORY[categoryKey] ?? 'todo',
    priorityName: asText(asJson(fields.priority).name),
  };
}

function toLink(raw: unknown): LinkedIssueFact | undefined {
  const link = asJson(raw);
  const type = asJson(link.type);
  const inward = link.inwardIssue !== undefined;
  const other = inward ? link.inwardIssue : link.outwardIssue;
  if (!other) return undefined;
  return {
    linkId: String(link.id ?? ''),
    linkType: asText(type.name) ?? '',
    phrase: asText(inward ? type.inward : type.outward) ?? '',
    issue: toIssueSummary(other),
  };
}

/** Affected services arrive as objects whose shape differs between sites; take a name or an id. */
function toServiceNames(value: unknown): string[] {
  return asList(value)
    .map((service) => asText(asJson(service).name) ?? asText(asJson(service).id))
    .filter((name): name is string => name !== undefined);
}

export function toIssueFacts(raw: unknown, siteFields: SiteFieldIds = {}): IssueFacts {
  const fields = asJson(asJson(raw).fields);
  const project = asJson(fields.project);
  const components = asList(fields.components)
    .map((component) => asText(asJson(component).name))
    .filter((name): name is string => name !== undefined);
  const affected = siteFields.affectedServices
    ? toServiceNames(fields[siteFields.affectedServices])
    : [];
  return {
    ...toIssueSummary(raw),
    projectKey: asText(project.key) ?? '',
    projectId: String(project.id ?? ''),
    projectName: asText(project.name) ?? '',
    resolution: asText(asJson(fields.resolution).name),
    resolvedAt: toIsoTime(fields.resolutiondate),
    createdAt: toIsoTime(fields.created) ?? new Date().toISOString(),
    assignee: toPerson(fields.assignee),
    reporter: toPerson(fields.reporter),
    labels: asList(fields.labels).filter((label): label is string => typeof label === 'string'),
    components,
    services: [...new Set([...affected, ...components])],
    links: asList(fields.issuelinks)
      .map(toLink)
      .filter((link): link is LinkedIssueFact => link !== undefined),
    hasSecurityLevel: fields.security !== null && fields.security !== undefined,
    isMajor: siteFields.majorIncident ? isMarkedMajor(fields[siteFields.majorIncident]) : false,
  };
}
