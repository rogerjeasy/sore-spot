/**
 * The bridge's one trust rule (architecture, 10.8): a request is accepted only with a valid
 * signature and a fresh timestamp. Both apps share this file, so they sign the same bytes.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const BRIDGE_HEADER = {
  timestamp: 'x-sore-spot-timestamp',
  signature: 'x-sore-spot-signature',
} as const;

/** A request older or newer than this is refused, so a captured one cannot be replayed later. */
export const FRESH_FOR_MS = 5 * 60 * 1000;

export const newBridgeSecret = (): string => randomBytes(32).toString('hex');

export const signBridgeBody = (secret: string, timestamp: string, body: string): string =>
  createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');

/** The headers that go with a body, signed now. */
export function bridgeHeaders(secret: string, body: string, now = Date.now()) {
  const timestamp = String(now);
  return {
    'Content-Type': 'application/json',
    [BRIDGE_HEADER.timestamp]: timestamp,
    [BRIDGE_HEADER.signature]: signBridgeBody(secret, timestamp, body),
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
