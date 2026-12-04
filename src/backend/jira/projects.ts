/** Projects, components and work types: what the sample loader and the form need of Jira. */
import { route } from '@forge/api';
import type { As } from './client';
import { jiraDelete, jiraGet, jiraPost, JiraError } from './client';
import type { CreatedIssue, NewIssue } from './writes';
import { toIssueFields } from './writes';

export interface ProjectRef {
  id: string;
  key: string;
  name: string;
}

export interface NewProject {
  key: string;
  name: string;
  description: string;
  leadAccountId: string;
}

/** A company-managed Kanban project: the plainest project Jira Software has. */
const TEMPLATE = 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic';

export async function createProject(project: NewProject, as: As): Promise<ProjectRef> {
  const created = await jiraPost<{ id: number | string; key: string }>(
    as,
    route`/rest/api/3/project`,
    {
      ...project,
      projectTypeKey: 'software',
      projectTemplateKey: TEMPLATE,
      assigneeType: 'UNASSIGNED',
    },
  );
  return { id: String(created.id), key: created.key, name: project.name };
}

/** Tries each key in turn, so a site that already uses one still gets its project. */
export async function createProjectWithFreeKey(
  project: Omit<NewProject, 'key'>,
  keys: readonly string[],
  as: As,
): Promise<ProjectRef> {
  let lastError: unknown;
  for (const key of keys) {
    try {
      return await createProject(
        { ...project, key, name: key === keys[0] ? project.name : `${project.name} ${key}` },
        as,
      );
    } catch (error) {
      lastError = error;
      // Only a taken key or name is worth another try.
      if (!(error instanceof JiraError) || error.status !== 400) break;
    }
  }
  throw lastError;
}

/** Moves a project to Jira's trash, from where a site admin can restore it. */
export const trashProject = (projectId: string): Promise<void> =>
  jiraDelete('app', route`/rest/api/3/project/${projectId}?enableUndo=true`);

export async function listProjects(as: As): Promise<ProjectRef[]> {
  const page = await jiraGet<{ values?: ProjectRef[] }>(
    as,
    route`/rest/api/3/project/search?maxResults=50&orderBy=name&action=create`,
  );
  return (page.values ?? []).map(({ id, key, name }) => ({ id: String(id), key, name }));
}

export const readProject = async (projectId: string): Promise<ProjectRef> => {
  const project = await jiraGet<ProjectRef>('app', route`/rest/api/3/project/${projectId}`);
  return { id: String(project.id), key: project.key, name: project.name };
};

interface IssueType {
  id: string;
  name: string;
  subtask: boolean;
  hierarchyLevel?: number;
}

/** The plain work type of a project: "Task" where it exists, else the first ordinary one. */
export async function findPlainIssueType(projectId: string): Promise<string> {
  const types = await jiraGet<IssueType[]>(
    'app',
    route`/rest/api/3/issuetype/project?projectId=${projectId}`,
  );
  const ordinary = types.filter((type) => !type.subtask && (type.hierarchyLevel ?? 0) === 0);
  const chosen = ordinary.find((type) => type.name === 'Task') ?? ordinary[0];
  if (!chosen) throw new Error('This project has no work type Sore Spot can use.');
  return chosen.id;
}

export const createComponent = (projectKey: string, name: string): Promise<unknown> =>
  jiraPost('app', route`/rest/api/3/component`, { name, project: projectKey });

const BULK_LIMIT = 50;

/** Creates many work items in few requests, in the order given. */
export async function createIssues(issues: readonly NewIssue[]): Promise<CreatedIssue[]> {
  const created: CreatedIssue[] = [];
  for (let start = 0; start < issues.length; start += BULK_LIMIT) {
    const batch = issues.slice(start, start + BULK_LIMIT);
    const response = await jiraPost<{ issues?: CreatedIssue[]; errors?: unknown[] }>(
      'app',
      route`/rest/api/3/issue/bulk`,
      { issueUpdates: batch.map((issue) => ({ fields: toIssueFields(issue) })) },
    );
    if ((response.issues ?? []).length !== batch.length) {
      throw new Error(
        `Jira created ${response.issues?.length ?? 0} of ${batch.length} work items.`,
      );
    }
    created.push(...(response.issues ?? []));
  }
  return created;
}
