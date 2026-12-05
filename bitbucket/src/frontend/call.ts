/** Calls to the companion's backend, typed by its contract. */
import { invoke } from '@forge/bridge';
import type { ApiName, Payload, Reply, Result } from '../shared/api';

type Args<N extends ApiName> = Payload<N> extends undefined ? [] : [Payload<N>];

export async function call<N extends ApiName>(name: N, ...args: Args<N>): Promise<Result<N>> {
  const reply = (await invoke(name, args[0] ?? {})) as Reply<Result<N>>;
  if (!reply.ok) throw new Error(reply.message);
  return reply.data;
}

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'Sore Spot could not do this. Try again.';
