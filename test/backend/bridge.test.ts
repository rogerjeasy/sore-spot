/** The bridge's public address: signed, fresh, once, and nobody it cannot vouch for. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bridgeHeaders } from '../../src/shared/bridge/signature';

const SECRET = 'c'.repeat(64);
const world = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  checks: [] as Array<{ accountId?: string; by: unknown }>,
  people: new Map<
    string,
    { accountId: string; accountType: string; active: boolean; displayName: string }
  >(),
}));

vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (key: string) => world.store.get(key),
    set: async (key: string, value: unknown, options?: { keyPolicy?: string }) => {
      if (options?.keyPolicy === 'FAIL_IF_EXISTS' && world.store.has(key))
        throw new Error('exists');
      world.store.set(key, value);
    },
  },
}));
vi.mock('../../src/backend/services/bridgePairing', () => ({
  readBridgeSecret: async () => SECRET,
}));
vi.mock('../../src/backend/services/pullRequestCheck', () => ({
  checkPullRequest: async (request: { accountId?: string }, by: unknown) => {
    world.checks.push({ accountId: request.accountId, by });
    return { kind: 'check', outcome: 'nothing', passes: true, summary: '', cards: [] };
  },
  answerPullRequest: async () => ({}),
}));
vi.mock('../../src/backend/services/pullRequestFiles', () => ({
  receivePullRequestFiles: async () => ({}),
}));
vi.mock('../../src/backend/services/pipelineDeployment', () => ({
  receivePipelineDeployment: async (request: { keys: string[] }) => ({
    kind: 'deployment',
    keys: request.keys,
  }),
}));
vi.mock('../../src/backend/services/workItems', () => ({
  UserError: class UserError extends Error {},
}));
vi.mock('../../src/backend/surfaces/setup', () => ({ ensureReady: async () => undefined }));
vi.mock('../../src/backend/clock', () => ({ setClock: async () => undefined }));
vi.mock('../../src/backend/jira/client', () => {
  class JiraError extends Error {
    constructor(readonly status: number) {
      super(`Jira failed with ${status}`);
    }
    get notFound() {
      return this.status === 404;
    }
  }
  return {
    JiraError,
    jiraGet: async (_as: string, path: { value: string }) => {
      const id = decodeURIComponent(path.value.split('accountId=')[1] ?? '');
      const person = world.people.get(id);
      if (!person) throw new JiraError(404);
      return person;
    },
  };
});
vi.mock('@forge/api', () => ({
  route: (strings: TemplateStringsArray, ...values: unknown[]) => ({
    value: strings.reduce((text, part, index) => text + part + (values[index] ?? ''), ''),
  }),
}));

const { bridge } = await import('../../src/backend/surfaces/bridge');

const post = (body: object, secret = SECRET) => {
  const text = JSON.stringify(body);
  const headers = Object.fromEntries(
    Object.entries(bridgeHeaders(secret, text)).map(([key, value]) => [key, [value]]),
  );
  return { method: 'POST', headers, body: text } as never;
};

const CHECK = {
  kind: 'check',
  repository: 'acme/api',
  paths: ['a.ts'],
  accountId: '5b10ac8d82e05b22cc7d4ef5',
};

beforeEach(() => {
  world.store.clear();
  world.checks = [];
  world.people = new Map([
    [
      '5b10ac8d82e05b22cc7d4ef5',
      {
        accountId: '5b10ac8d82e05b22cc7d4ef5',
        accountType: 'atlassian',
        active: true,
        displayName: 'Ada',
      },
    ],
    ['gone', { accountId: 'gone', accountType: 'atlassian', active: false, displayName: 'Gone' }],
    ['robot', { accountId: 'robot', accountType: 'app', active: true, displayName: 'Robot' }],
  ]);
});

describe('bridge', () => {
  it('accepts a signed request once, and refuses the same request again', async () => {
    const request = post(CHECK);
    expect((await bridge(request)).statusCode).toBe(200);
    const again = await bridge(request);
    expect(again.statusCode).toBe(409);
    expect(world.checks).toHaveLength(1);
  });
  it('refuses a request signed with another secret, and remembers nothing for it', async () => {
    expect((await bridge(post(CHECK, 'd'.repeat(64)))).statusCode).toBe(401);
    expect(world.store.size).toBe(0);
  });
  it('hands a pipeline’s deployment to the deployment service, with no person', async () => {
    const response = await bridge(
      post({
        kind: 'deployment',
        repository: 'acme/app',
        keys: ['FERN-15'],
        accountId: '5b10ac8d82e05b22cc7d4ef5',
        state: 'successful',
        environment: { name: 'production', type: 'production' },
        pipeline: { provider: 'GitHub Actions', name: 'workflow Deploy', runId: 12 },
      }),
    );
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body ?? '{}')).toEqual({ kind: 'deployment', keys: ['FERN-15'] });
    expect(world.checks).toHaveLength(0);
  });
  it('says plainly what is wrong with a deployment it cannot read', async () => {
    const response = await bridge(post({ kind: 'deployment', repository: 'acme/app', keys: [] }));
    expect(response.statusCode).toBe(400);
    expect(response.body).toMatch(/names no work item/);
  });
  it('accepts only POST', async () => {
    expect((await bridge({ method: 'GET', headers: {}, body: '' } as never)).statusCode).toBe(405);
  });
  it.each([
    ['an active person', '5b10ac8d82e05b22cc7d4ef5', '5b10ac8d82e05b22cc7d4ef5'],
    ['an account Jira does not know', '6c20bd9e93f16c33dd8e5fa6', undefined],
    ['a deactivated account', 'gone', undefined],
    ['an app account', 'robot', undefined],
  ])('a body naming %s', async (_label, accountId, kept) => {
    await bridge(post({ ...CHECK, accountId }));
    expect(world.checks[0]?.accountId).toBe(kept);
  });
});
