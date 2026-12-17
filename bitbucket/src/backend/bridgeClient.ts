/** Calls Sore Spot's bridge: one signed POST, with a time limit. */
import { fetch } from '@forge/api';
import type { BridgeReply, BridgeRequest } from '../../../src/shared/bridge/protocol';
import { pairingIdInUrl } from '../../../src/shared/bridge/scope';
import { bridgeHeaders } from '../../../src/shared/bridge/signature';
import { PlainError } from '../shared/api';
import type { Pairing } from './pairing';

const TIME_LIMIT_MS = 15_000;

/**
 * No check came back: either no connection was made (BridgeNotConnected, the only failure the
 * merge check passes), or Sore Spot was reached and failed (BridgeSlow, which holds the merge).
 */
export class BridgeUnreachable extends Error {}

/**
 * No connection was made: the network, an unknown host, a refused socket. The merge passes,
 * and says so. An author cannot cause this with what the pull request holds.
 */
export class BridgeNotConnected extends BridgeUnreachable {}

/**
 * Connected, but no reply in time, a 5xx, or a connection dropped after it was made (a reset, a
 * broken pipe, a socket error). Sore Spot was reached, so the merge is held; a small ping only
 * chooses the words.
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

/** Failures before any byte reached Sore Spot: only these let the merge through unchecked. */
const BEFORE_CONNECTING =
  /^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT)\b/;
/**
 * Failures after a connection may have been made: a reset, a broken pipe, a socket timeout, or
 * Forge's own fetch error ("socket hang up"). Sore Spot may have been reached: the merge is held.
 */
const MAYBE_CONNECTED = /^(ECONNRESET|EPIPE|ETIMEDOUT|UND_ERR_)/;

const codeOf = (error: Error): string =>
  String((error as { code?: unknown }).code ?? error.message ?? '');

/** How a failed fetch failed. undici's "fetch failed" is judged by the error it wraps. */
function failureOf(error: unknown): 'not connected' | 'slow' | 'other' {
  if (!(error instanceof Error)) return 'other';
  if (error instanceof TypeError && error.message === 'fetch failed') {
    const cause = (error as { cause?: unknown }).cause;
    return cause instanceof Error
      ? failureOf(cause) === 'not connected'
        ? 'not connected'
        : 'slow'
      : 'slow';
  }
  if (error.name === 'ConnectTimeoutError' || BEFORE_CONNECTING.test(codeOf(error)))
    return 'not connected';
  if (error.name === 'FUNCTION_FETCH_ERR' || MAYBE_CONNECTED.test(codeOf(error))) return 'slow';
  return 'other';
}

/** One POST. Any other error is thrown as it is, and holds the merge. */
async function send(url: string, headers: Record<string, string>, body: string) {
  try {
    const response = await fetch(url, { method: 'POST', headers, body });
    return { status: response.status, ok: response.ok, text: await response.text() };
  } catch (error) {
    const failure = failureOf(error);
    if (failure === 'other') throw error;
    if (failure === 'slow')
      throw new BridgeSlow(
        `Sore Spot's connection failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    throw new BridgeNotConnected(
      `Sore Spot could not be reached: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
