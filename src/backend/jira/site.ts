/**
 * What Sore Spot can learn about the site by itself: its priorities, whether a code host
 * and a pipeline report to Jira, and where its own two fields live.
 */
import { route } from '@forge/api';
import type { PressureFieldIds, SiteState } from '../../shared/settings';
import type { FieldPlaces } from '../../shared/siteFields';
import { mergeFieldPlaces } from '../../shared/siteFields';
import { FIELD_MODULE } from '../keys';
import { latestEvidence } from '../store/ledger/evidence';
import { unknownSite } from '../store/support/settings';
import { jiraGet } from './client';
import { findAnyDeployed } from './deployments';
import { anyIssue } from './issues';

interface Field {
  id: string;
  name: string;
  schema?: { custom?: string };
}

const AFFECTED_SERVICES_TYPE = 'service-entity-field-cftype';
const MAJOR_INCIDENT_TYPE = 'major-incident-entity-field-cftype';

const orDefault = async <T>(read: () => Promise<T>, fallback: T): Promise<T> => {
  try {
    return await read();
  } catch {
    return fallback;
  }
};

async function readPriorityOrder(): Promise<string[]> {
  const priorities = await jiraGet<Array<{ name: string }>>('app', route`/rest/api/3/priority`);
  return priorities.map((priority) => priority.name);
}

const isModuleField = (field: Field, moduleKey: string): boolean =>
  field.schema?.custom?.endsWith(`/static/${moduleKey}`) ?? false;

function locateFields(fields: Field[]): FieldPlaces {
  const pressureFields: PressureFieldIds = {
    runInto: fields.find((field) => isModuleField(field, FIELD_MODULE.runInto))?.id,
    workWaiting: fields.find((field) => isModuleField(field, FIELD_MODULE.workWaiting))?.id,
  };
  const affected = fields.find((field) => field.schema?.custom?.includes(AFFECTED_SERVICES_TYPE));
  const major = fields.find((field) => field.schema?.custom?.includes(MAJOR_INCIDENT_TYPE));
  return { pressureFields, affectedServicesField: affected?.id, majorIncidentField: major?.id };
}

const readFields = (): Promise<Field[]> => jiraGet<Field[]>('app', route`/rest/api/3/field`);

/** One look at the site's field list: where Sore Spot's own fields and JSM's fields are. */
export const readFieldPlaces = async (): Promise<FieldPlaces> => locateFields(await readFields());

/**
 * A pipeline reports to Jira when some work item has a production deployment that
 * Sore Spot's own test pipeline did not record. A pipeline that reports through the bridge
 * (E6) is a real pipeline: Sore Spot only carried its record into Jira.
 */
async function detectDeploymentInfo(): Promise<boolean> {
  const deployed = await findAnyDeployed();
  if (deployed.length === 0) return false;
  const ours = new Set(
    (await latestEvidence(deployed))
      .filter((evidence) => evidence.kind !== 'E6')
      .map((evidence) => evidence.workItemId),
  );
  return deployed.some((issueId) => !ours.has(issueId));
}

interface ServerInfo {
  baseUrl?: string;
  serverTimeZone?: string;
}

/** Examines the site. Each reading falls back to the safe assumption when it fails. */
export async function detectSite(previous?: SiteState): Promise<SiteState> {
  const base = previous ?? unknownSite();
  const [priorityOrder, fields, serverInfo, hasCodeHost, hasDeploymentInfo] = await Promise.all([
    orDefault(readPriorityOrder, base.priorityOrder),
    orDefault(readFields, []),
    orDefault(() => jiraGet<ServerInfo>('app', route`/rest/api/3/serverInfo`), {}),
    anyIssue('development[commits].all > 0', 'app'),
    orDefault(detectDeploymentInfo, false),
  ]);
  return {
    ...base,
    priorityOrder: priorityOrder.length ? priorityOrder : base.priorityOrder,
    baseUrl: serverInfo.baseUrl ?? base.baseUrl,
    timeZone: serverInfo.serverTimeZone ?? base.timeZone,
    hasCodeHost: hasCodeHost ?? false,
    hasDeploymentInfo,
    ...mergeFieldPlaces(locateFields(fields), base.pressureFields),
    detectedAt: new Date().toISOString(),
  };
}
