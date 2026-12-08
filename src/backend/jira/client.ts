/**
 * The one door to Jira's REST interface.
 *
 * Two ways of reading (architecture, section 4.5): for a person on a screen, Sore Spot
 * reads as that person, so Jira's own permissions apply. In the background it reads as
 * the app. Every caller says which.
 */
import api from '@forge/api';
import type { Route } from '@forge/api';

import type { Method } from './retry';
import { nextDelay, retryAfterMs } from './retry';

export type As = 'app' | 'user';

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

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

type JiraResponse = Awaited<ReturnType<ReturnType<typeof api.asApp>['requestJira']>>;

/**
 * Sends one request, and again when Jira is busy or briefly failing (see retry.ts): honours
 * Retry-After, backs off, and gives up after three attempts or eight seconds of waiting.
 */
async function sendWithRetry(
  as: As,
  method: Method,
  path: Route,
  body?: unknown,
): Promise<JiraResponse> {
  const requester = as === 'app' ? api.asApp() : api.asUser();
  const init = {
    method,
    headers: JSON_HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  };
  let waited = 0;
  for (let attempt = 1; ; attempt += 1) {
    const response = await requester.requestJira(path, init);
    if (response.ok) return response;
    const retryAfter = retryAfterMs(response.headers?.get?.('retry-after'));
    const delay = nextDelay({
      status: response.status,
      method,
      path: path.value,
      attempt,
      retryAfter,
      waited,
    });
    if (delay === undefined) return response;
    await wait(delay);
    waited += delay;
  }
}

async function send(as: As, method: Method, path: Route, body?: unknown): Promise<Response> {
  const response = await sendWithRetry(as, method, path, body);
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
