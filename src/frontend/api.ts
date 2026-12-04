/** Calls to the backend, typed by the one contract both sides share. */
import { invoke } from '@forge/bridge';
import type { ApiName, Payload, Reply, Result } from '../shared/api';

/** A refusal the person can act on. Its message is already in Sore Spot's words. */
export class CallError extends Error {}

type Args<N extends ApiName> = Payload<N> extends undefined ? [] : [Payload<N>];

export async function call<N extends ApiName>(name: N, ...args: Args<N>): Promise<Result<N>> {
  const payload = args[0] as Record<string, unknown> | undefined;
  const reply = (await invoke(name, payload)) as Reply<Result<N>>;
  if (!reply.ok) throw new CallError(reply.message);
  return reply.data;
}

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'Sore Spot could not do this. Try again.';
