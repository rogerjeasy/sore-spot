/**
 * The bridge's one trust rule (architecture, 10.8): a request is accepted only with a valid
 * signature and a fresh timestamp. Both apps share this file, so they sign the same bytes.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const BRIDGE_HEADER = {
  timestamp: 'x-sore-spot-timestamp',
  signature: 'x-sore-spot-signature',
  /** The scoped pairing whose secret signed the body. Not signed itself: it only picks a key. */
  pairing: 'x-sore-spot-pairing',
} as const;

/** A request older or newer than this is refused, so a captured one cannot be replayed later. */
export const FRESH_FOR_MS = 5 * 60 * 1000;

/**
 * Within its five fresh minutes a captured request could still be sent again. The receiver
 * remembers each signature it accepted for as long as the request stays fresh, under this key,
 * and refuses it the second time. Every request the companion sends is signed at its own
 * moment, so a real request never repeats a signature.
 */
export const replayKey = (signature: string): string =>
  `bridge-seen:${createHash('sha256').update(signature).digest('hex').slice(0, 48)}`;

/** How long a signature is remembered: as long as its request could be accepted, and a minute. */
export const REMEMBER_FOR_SECONDS = 2 * (FRESH_FOR_MS / 1000) + 60;

export const newBridgeSecret = (): string => randomBytes(32).toString('hex');

export const signBridgeBody = (secret: string, timestamp: string, body: string): string =>
  createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');

/**
 * The headers that go with a body, signed now. A scoped pairing's id goes with them, so the
 * receiver knows which secret to check; the site-wide secret names none.
 */
export function bridgeHeaders(
  secret: string,
  body: string,
  now = Date.now(),
  pairingId?: string,
): Record<string, string> {
  const timestamp = String(now);
  return {
    'Content-Type': 'application/json',
    [BRIDGE_HEADER.timestamp]: timestamp,
    [BRIDGE_HEADER.signature]: signBridgeBody(secret, timestamp, body),
    ...(pairingId ? { [BRIDGE_HEADER.pairing]: pairingId } : {}),
  };
}

export function isSignedBridgeBody(
  secret: string,
  signed: { timestamp?: string; signature?: string; body: string },
  now = Date.now(),
): boolean {
  const at = Number(signed.timestamp);
  if (!Number.isFinite(at) || Math.abs(now - at) > FRESH_FOR_MS) return false;
  if (!signed.signature || !/^[0-9a-f]{64}$/.test(signed.signature)) return false;
  const expected = Buffer.from(signBridgeBody(secret, String(at), signed.body), 'hex');
  return timingSafeEqual(expected, Buffer.from(signed.signature, 'hex'));
}
