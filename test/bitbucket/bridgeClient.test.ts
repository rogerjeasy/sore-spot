/**
 * The Bitbucket app's call to Sore Spot: what it counts as out of reach (the merge passes) and
 * what as a refusal (the merge is held).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Response = { status: number; ok: boolean; text: () => Promise<string> };
const net = vi.hoisted(() => ({ respond: undefined as undefined | (() => Promise<Response>) }));
// The Bitbucket app has its own copy of @forge/api.
vi.mock('../../bitbucket/node_modules/@forge/api', () => ({ fetch: () => net.respond?.() }));

const { BridgeRefused, BridgeUnreachable, callBridge } =
  await import('../../bitbucket/src/backend/bridgeClient');
const { PlainError } = await import('../../bitbucket/src/shared/api');

const PAIRING = { url: 'https://bridge.test/x?pairing=0123456789abcdef', secret: 's'.repeat(64) };
const answer = (status: number, body: string) => () =>
  Promise.resolve({ status, ok: status >= 200 && status < 300, text: async () => body });
const call = () => callBridge(PAIRING, { kind: 'ping' });

beforeEach(() => {
  net.respond = undefined;
});

describe('callBridge', () => {
  it('a 400 is a refusal, in Sore Spot’s own words', async () => {
    net.respond = answer(400, JSON.stringify({ error: 'The request names no repository.' }));
    const error = await call().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(BridgeRefused);
    expect(error).toBeInstanceOf(PlainError);
    expect((error as Error).message).toBe('The request names no repository.');
  });
  it.each([401, 403, 404, 409, 413, 429])('a %i is a refusal', async (status) => {
    net.respond = answer(status, '');
    await expect(call()).rejects.toBeInstanceOf(BridgeRefused);
  });
  it.each([500, 502, 503])('a %i is Sore Spot out of reach', async (status) => {
    net.respond = answer(status, '');
    await expect(call()).rejects.toBeInstanceOf(BridgeUnreachable);
  });
  it('a network failure is Sore Spot out of reach', async () => {
    net.respond = () => Promise.reject(new TypeError('fetch failed'));
    await expect(call()).rejects.toBeInstanceOf(BridgeUnreachable);
  });
  it('a reply that is not JSON is a refusal: Sore Spot answered, but not in a way that can pass', async () => {
    net.respond = answer(200, '<html>login</html>');
    await expect(call()).rejects.toBeInstanceOf(BridgeRefused);
  });
});
