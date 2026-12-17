/** Calls Sore Spot's bridge: one signed POST, with a time limit. */
import { fetch } from '@forge/api';
import type { BridgeReply, BridgeRequest } from '../../../src/shared/bridge/protocol';
import { pairingIdInUrl } from '../../../src/shared/bridge/scope';
import { bridgeHeaders } from '../../../src/shared/bridge/signature';
import { PlainError } from '../shared/api';
import type { Pairing } from './pairing';

const TIME_LIMIT_MS = 15_000;

/**
 * Sore Spot could not be reached: no reply in time, the network, or a 5xx. Only then does the
 * merge check fail open, and say so.
 */
export class BridgeUnreachable extends Error {}

/**
 * Sore Spot answered and refused: a 4xx, or a reply that cannot be read. The merge is held: a
 * refusal is never read as "nothing is asked".
 */
export class BridgeRefused extends PlainError {}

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
  // Says which code host speaks: a workspace's own pairing speaks for Bitbucket only.
  const body = JSON.stringify({ ...request, host: 'bitbucket' });
  // A workspace's own pairing is named in its address; the shared secret's address names none.
  const headers = bridgeHeaders(pairing.secret, body, Date.now(), pairingIdInUrl(pairing.url));
  const { status, ok, text } = await within(send(pairing.url, headers, body), TIME_LIMIT_MS);
  if (status === 400) throw new BridgeRefused(errorOf(text) ?? 'Sore Spot refused this.');
  if (status === 401) throw new BridgeRefused('Sore Spot did not accept the pairing. Pair again.');
  if (status >= 400 && status < 500) throw new BridgeRefused(`Sore Spot refused this (${status}).`);
  if (!ok) throw new BridgeUnreachable(`Sore Spot answered ${status}.`);
  try {
    return JSON.parse(text) as R;
  } catch {
    throw new BridgeRefused('Sore Spot sent a reply this app could not read.');
  }
}

/** One POST. A failure of the network itself is Sore Spot out of reach. */
async function send(url: string, headers: Record<string, string>, body: string) {
  try {
    const response = await fetch(url, { method: 'POST', headers, body });
    return { status: response.status, ok: response.ok, text: await response.text() };
  } catch (error) {
    throw new BridgeUnreachable(
      `Sore Spot could not be reached: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
