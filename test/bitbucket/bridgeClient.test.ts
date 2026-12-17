/**
 * The Bitbucket app's call to Sore Spot: what it counts as out of reach (the merge passes) and
 * what as a refusal (the merge is held).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Response = { status: number; ok: boolean; text: () => Promise<string> };
const net = vi.hoisted(() => ({ respond: undefined as undefined | (() => Promise<Response>) }));
// The Bitbucket app has its own copy of @forge/api.
vi.mock('../../bitbucket/node_modules/@forge/api', () => ({ fetch: () => net.respond?.() }));

const { BridgeNotConnected, BridgeRefused, BridgeSlow, BridgeUnreachable, callBridge } =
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
  it.each([500, 502, 503])(
    'a %i reached Sore Spot, too slow or failing: to be confirmed',
    async (status) => {
      net.respond = answer(status, '');
      const error = await call().catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(BridgeSlow);
      expect(error).toBeInstanceOf(BridgeUnreachable);
    },
  );
  it('no reply in time: too slow, to be confirmed', async () => {
    vi.useFakeTimers();
    net.respond = () => new Promise(() => undefined);
    const pending = call().catch((caught: unknown) => caught);
    await vi.advanceTimersByTimeAsync(16_000);
    expect(await pending).toBeInstanceOf(BridgeSlow);
    vi.useRealTimers();
  });
  it.each([
    ['undici', Object.assign(new TypeError('fetch failed'), { cause: new Error('ECONNREFUSED') })],
    [
      'a connect time-out',
      Object.assign(new Error('connect'), { code: 'UND_ERR_CONNECT_TIMEOUT' }),
    ],
    ['a refused socket', Object.assign(new Error('connect'), { code: 'ECONNREFUSED' })],
    ['an unknown host', Object.assign(new Error('getaddrinfo'), { code: 'ENOTFOUND' })],
  ])('could not connect (%s): Sore Spot out of reach', async (_what, failure) => {
    net.respond = () => Promise.reject(failure);
    await expect(call()).rejects.toBeInstanceOf(BridgeNotConnected);
  });
  it.each([
    ['Forge', Object.assign(new Error('socket hang up'), { name: 'FUNCTION_FETCH_ERR' })],
    ['a reset', Object.assign(new Error('read'), { code: 'ECONNRESET' })],
    ['a broken pipe', Object.assign(new Error('write'), { code: 'EPIPE' })],
    ['a socket error', Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' })],
    [
      'undici, mid-request',
      Object.assign(new TypeError('fetch failed'), {
        cause: Object.assign(new Error('reset'), { code: 'ECONNRESET' }),
      }),
    ],
    ['undici, no cause', new TypeError('fetch failed')],
  ])(
    'a failure after connecting (%s) is too slow, to be confirmed by a ping',
    async (_what, failure) => {
      net.respond = () => Promise.reject(failure);
      await expect(call()).rejects.toBeInstanceOf(BridgeSlow);
    },
  );
  it('any other error is not "out of reach": it is thrown as it is, and holds the merge', async () => {
    net.respond = () => Promise.reject(new RangeError('a bug'));
    const error = await call().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(RangeError);
    expect(error).not.toBeInstanceOf(BridgeUnreachable);
    const egress = Object.assign(new Error('not allowed'), {
      name: 'REQUEST_EGRESS_ALLOWLIST_ERR',
    });
    net.respond = () => Promise.reject(egress);
    expect(await call().catch((caught: unknown) => caught)).not.toBeInstanceOf(BridgeUnreachable);
  });
  it('a reply that is not JSON is a refusal: Sore Spot answered, but not in a way that can pass', async () => {
    net.respond = answer(200, '<html>login</html>');
    await expect(call()).rejects.toBeInstanceOf(BridgeRefused);
  });
});
