/** Calls Sore Spot's bridge: one signed POST, with a time limit. */
import { fetch } from '@forge/api';
import type { BridgeReply, BridgeRequest } from '../../../src/shared/bridge/protocol';
import { bridgeHeaders } from '../../../src/shared/bridge/signature';
import { PlainError } from '../shared/api';
import type { Pairing } from './pairing';

const TIME_LIMIT_MS = 15_000;

/** Sore Spot could not be reached, or failed: the check fails open and says so. */
export class BridgeUnreachable extends Error {}

function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new BridgeUnreachable('Sore Spot took too long.')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

const errorOf = (text: string): string | undefined => {
  try {
    return (JSON.parse(text) as { error?: string }).error;
  } catch {
    return undefined;
  }
};

export async function callBridge<R extends BridgeReply>(
  pairing: Pairing,
  request: BridgeRequest,
): Promise<R> {
  const body = JSON.stringify(request);
  const response = await within(
    fetch(pairing.url, { method: 'POST', headers: bridgeHeaders(pairing.secret, body), body }),
    TIME_LIMIT_MS,
  );
  const text = await response.text();
  if (response.status === 400) throw new PlainError(errorOf(text) ?? 'Sore Spot refused this.');
  if (response.status === 401)
    throw new BridgeUnreachable('Sore Spot did not accept the pairing. Pair again.');
  if (!response.ok) throw new BridgeUnreachable(`Sore Spot answered ${response.status}.`);
  return JSON.parse(text) as R;
}
