/**
 * The one door to Jira's REST interface.
 *
 * Two ways of reading (architecture, section 4.5): for a person on a screen, Sore Spot
 * reads as that person, so Jira's own permissions apply. In the background it reads as
 * the app. Every caller says which.
 */
import api from '@forge/api';
import type { Route } from '@forge/api';

export type As = 'app' | 'user';
type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** A request Jira refused. Logs carry the status and nothing of the content. */
export class JiraError extends Error {
  constructor(
    readonly status: number,
    readonly method: Method,
    detail: string,
  ) {
    super(`Jira ${method} failed with ${status}: ${detail}`);
    this.name = 'JiraError';
  }

  get notFound(): boolean {
    return this.status === 404;
  }

  get forbidden(): boolean {
    return this.status === 401 || this.status === 403;
  }
}

const MAX_DETAIL = 300;
const JSON_HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };

async function send(as: As, method: Method, path: Route, body?: unknown): Promise<Response> {
  const requester = as === 'app' ? api.asApp() : api.asUser();
  const response = await requester.requestJira(path, {
    method,
    headers: JSON_HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, MAX_DETAIL);
    throw new JiraError(response.status, method, detail);
  }
  return response as unknown as Response;
}

async function parse<T>(response: Response): Promise<T> {
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const jiraGet = async <T>(as: As, path: Route): Promise<T> =>
  parse<T>(await send(as, 'GET', path));

export const jiraPost = async <T>(as: As, path: Route, body: unknown): Promise<T> =>
  parse<T>(await send(as, 'POST', path, body));

export const jiraPut = async <T>(as: As, path: Route, body: unknown): Promise<T> =>
  parse<T>(await send(as, 'PUT', path, body));

export const jiraDelete = async (as: As, path: Route): Promise<void> => {
  await send(as, 'DELETE', path);
};

/** Runs a read that may legitimately find nothing, and says so with undefined. */
export async function orUndefined<T>(read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof JiraError && (error.notFound || error.forbidden)) return undefined;
    throw error;
  }
}
