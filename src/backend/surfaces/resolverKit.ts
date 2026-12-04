/** The small frame every screen call runs in: who is calling, readiness, and the reply. */
import Resolver from '@forge/resolver';
import type { Api, ApiName, Payload, Reply, Result } from '../../shared/api';
import type { Actor } from '../../shared/domain';
import type { Requester } from '../requester';
import { UserError } from '../services/workItems';
import { requesterOf } from './requesters';
import { ensureReady } from './setup';

/** The work item a panel sits on, as the platform reports it. */
export interface IssueContext {
  id: string;
  key: string;
}

export interface Caller {
  /** A screen is used by a person, by construction. */
  actor: Actor;
  /** The person with a name to show. Read only when a call writes a name down. */
  named(): Promise<Requester>;
  issue?: IssueContext;
}

export type Handler<N extends ApiName> = (
  payload: Payload<N>,
  caller: Caller,
) => Promise<Result<N>>;
export type Handlers = { [N in ApiName]: Handler<N> };

interface Request {
  payload: unknown;
  context: { accountId?: string; extension?: { issue?: Partial<IssueContext> } };
}

function callerOf(request: Request): Caller {
  const { accountId, extension } = request.context;
  const issue = extension?.issue;
  return {
    actor: { kind: 'person', accountId },
    named: () => requesterOf(accountId, 'user'),
    issue: issue?.id && issue.key ? { id: String(issue.id), key: issue.key } : undefined,
  };
}

const GENERIC = 'Sore Spot could not do this. This is an error, not a clear result. Try again.';

async function reply<T>(run: () => Promise<T>): Promise<Reply<T>> {
  try {
    await ensureReady();
    return { ok: true, data: await run() };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, message: error.message };
    // Logs carry what failed and nothing of what a card says.
    console.error('screen call failed', error instanceof Error ? error.message : error);
    return { ok: false, message: GENERIC };
  }
}

/** Builds the resolver from the handlers. The contract in shared/api.ts names every one. */
export function defineResolver(handlers: Handlers) {
  const resolver = new Resolver();
  for (const name of Object.keys(handlers) as ApiName[]) {
    const handler = handlers[name] as Handler<typeof name>;
    resolver.define(name, (request) => {
      const typed = request as unknown as Request;
      return reply(() => handler(typed.payload as Payload<typeof name>, callerOf(typed)));
    });
  }
  return resolver.getDefinitions();
}

export type { Api };
