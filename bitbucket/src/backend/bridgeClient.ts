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
 * No connection was made: the network, an unknown host, a refused socket. The merge passes,
 * and says so. An author cannot cause this with what the pull request holds.
 */
export class BridgeNotConnected extends BridgeUnreachable {}

/**
 * Connected, but no reply in time, or a 5xx to this request. A very large change could cause
 * that on purpose, so the merge check asks Sore Spot again with a small ping before it passes.
 */
export class BridgeSlow extends BridgeUnreachable {}

/**
 * Sore Spot answered and refused: a 4xx, or a reply that cannot be read. The merge is held: a
 * refusal is never read as "nothing is asked".
 */
export class BridgeRefused extends PlainError {}

function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new BridgeSlow('Sore Spot took too long.')), ms);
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
  if (!ok) throw new BridgeSlow(`Sore Spot answered ${status}.`);
  try {
    return JSON.parse(text) as R;
  } catch {
    throw new BridgeRefused('Sore Spot sent a reply this app could not read.');
  }
}

/** Forge's and Node's names for a fetch that made no connection. */
const NOT_CONNECTED_NAMES = new Set(['FUNCTION_FETCH_ERR', 'ConnectTimeoutError']);
const NOT_CONNECTED_CODES =
  /^(ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|EPIPE|UND_ERR_)/;

/** A failure of the network itself, never a bug: only this lets the merge through unchecked. */
function notConnected(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  return (
    NOT_CONNECTED_NAMES.has(error.name) ||
    (typeof code === 'string' && NOT_CONNECTED_CODES.test(code)) ||
    // undici: "fetch failed", with the network's own error as its cause.
    (error instanceof TypeError && error.message === 'fetch failed')
  );
}

/** One POST. Any other error is thrown as it is, and holds the merge. */
async function send(url: string, headers: Record<string, string>, body: string) {
  try {
    const response = await fetch(url, { method: 'POST', headers, body });
    return { status: response.status, ok: response.ok, text: await response.text() };
  } catch (error) {
    if (!notConnected(error)) throw error;
    throw new BridgeNotConnected(
      `Sore Spot could not be reached: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
