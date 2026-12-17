/**
 * The bridge's public address: signed, fresh, once, by a pairing that speaks for the repository
 * the request names, and nobody it cannot vouch for. The pairing service is real; the store,
 * Jira and the services behind the bridge are replaced.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BRIDGE_HEADER, bridgeHeaders } from '../../src/shared/bridge/signature';

const SECRET = 'c'.repeat(64);
const ADA = '5b10ac8d82e05b22cc7d4ef5';
const world = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  secrets: new Map<string, unknown>(),
  admin: true,
  checks: [] as Array<{
    accountId?: string;
    by: unknown;
    publicRepository?: boolean;
    externalId?: string;
  }>,
  answers: [] as Array<{ accountId?: string; by: unknown }>,
  people: new Map<
    string,
    { accountId: string; accountType: string; active: boolean; displayName: string }
  >(),
  /** Who can browse which work item: "KEY:accountId". */
  browsers: new Set<string>(),
  jiraDown: false,
  /** The approved places of each sore spot, as far as their repository goes. */
  places: [] as Array<{ soreSpotId: string; repository?: string; status: string }>,
  bindings: [] as unknown[],
  /** Run when a secret is kept: a change that takes this long. */
  onSecret: undefined as (() => void) | undefined,
  kvsDown: false,
  deleteFails: false,
}));

vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (key: string) => {
      if (world.kvsDown) throw new Error('storage is down');
      return world.store.get(key);
    },
    set: async (key: string, value: unknown, options?: { keyPolicy?: string }) => {
      if (options?.keyPolicy === 'FAIL_IF_EXISTS' && world.store.has(key))
        throw new Error('exists');
      world.store.set(key, value);
    },
    delete: async (key: string) => void world.store.delete(key),
    getSecret: async (key: string) => world.secrets.get(key),
    setSecret: async (key: string, value: unknown) => {
      world.onSecret?.();
      world.secrets.set(key, value);
    },
    deleteSecret: async (key: string) => {
      if (world.deleteFails) throw new Error('storage is down');
      world.secrets.delete(key);
    },
  },
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({ isJiraAdmin: async () => world.admin }));
vi.mock('../../src/backend/services/pullRequestCheck', () => ({
  checkPullRequest: async (
    request: { accountId?: string; externalId?: string },
    by: unknown,
    options?: { publicRepository?: boolean },
  ) => {
    world.checks.push({
      accountId: request.accountId,
      by,
      ...options,
      ...(request.externalId ? { externalId: request.externalId } : {}),
    });
    return { kind: 'check', outcome: 'nothing', passes: true, summary: '', cards: [] };
  },
  answerPullRequest: async (request: { accountId?: string }, by: unknown) => {
    world.answers.push({ accountId: request.accountId, by });
    return { kind: 'check', outcome: 'nothing', passes: true, summary: '', cards: [] };
  },
}));
vi.mock('../../src/backend/services/pullRequestFiles', () => ({
  receivePullRequestFiles: async (_request: unknown, binding: unknown) => {
    world.bindings.push(binding);
    return { kind: 'fix_files', soreSpots: 0, proposed: 0 };
  },
}));
vi.mock('../../src/backend/services/backfill', () => ({
  receiveBackfill: async (_request: unknown, binding: unknown) => {
    world.bindings.push(binding);
    return { kind: 'backfill' };
  },
  receiveBackfillKeys: async (_request: unknown, binding: unknown) => {
    world.bindings.push(binding);
    return { kind: 'backfill_keys', asked: 1, keys: [], refs: [] };
  },
}));
vi.mock('../../src/backend/services/historyHits', () => ({
  receiveBackfillHits: async (_request: unknown, binding: unknown) => {
    world.bindings.push(binding);
    return { kind: 'backfill_hits', changesSeen: 1, hits: 1, already: 0, soreSpots: 1, ignored: 0 };
  },
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpot: async (id: string) => (id === 'gone' ? undefined : { id }),
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  listEntriesOf: async (ids: string[]) =>
    world.places.filter((place) => ids.includes(place.soreSpotId)),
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
  const param = (path: string, name: string) =>
    decodeURIComponent(new URL(`https://jira${path}`).searchParams.get(name) ?? '');
  return {
    JiraError,
    jiraGet: async (_as: string, path: { value: string }) => {
      if (world.jiraDown) throw new JiraError(503);
      const id = param(path.value, 'accountId');
      if (path.value.startsWith('/rest/api/3/user/viewissue/search')) {
        const key = param(path.value, 'issueKey');
        return world.browsers.has(`${key}:${id}`) ? [{ accountId: id }] : [];
      }
      const person = world.people.get(id);
      if (!person) throw new JiraError(404);
      return person;
    },
  };
});
vi.mock('@forge/api', () => ({
  route: (strings: TemplateStringsArray, ...values: unknown[]) => ({
    value: strings.reduce(
      (text, part, index) =>
        text + part + (index < values.length ? encodeURIComponent(String(values[index])) : ''),
      '',
    ),
  }),
  webTrigger: { getUrl: async () => 'https://abc.hello.atlassian-dev.net/x1/token' },
}));

const { bridge } = await import('../../src/backend/surfaces/bridge');
const { isPublicSigner, issueDeploySecret, pairBridge, readBridge, setBridgePublic, unpairBridge } =
  await import('../../src/backend/services/bridgePairing');

const post = (
  body: object,
  secret = SECRET,
  extra: { headers?: Record<string, string>; query?: Record<string, string> } = {},
) => {
  const text = JSON.stringify(body);
  const headers = Object.fromEntries(
    Object.entries({ ...bridgeHeaders(secret, text), ...extra.headers }).map(([key, value]) => [
      key,
      [value],
    ]),
  );
  const queryParameters = Object.fromEntries(
    Object.entries(extra.query ?? {}).map(([key, value]) => [key, [value]]),
  );
  return { method: 'POST', headers, queryParameters, body: text } as never;
};

const CHECK = { kind: 'check', repository: 'acme/api', paths: ['a.ts'], accountId: ADA };
const ANSWER = {
  kind: 'answer',
  repository: 'acme/api',
  paths: ['a.ts'],
  accountId: ADA,
  workItemKey: 'FERN-22',
  soreSpotId: 's1',
  answer: 'not_affected',
  reason: 'Only the docs changed.',
};

const bodyOf = (response: { body?: string }) => JSON.parse(response.body ?? '{}');

beforeEach(() => {
  world.store.clear();
  world.onSecret = undefined;
  world.secrets = new Map([['bridge-secret', SECRET]]);
  world.store.set('bridge-pairing', { pairedAt: '2026-12-01T10:00:00.000Z', pairedBy: 'Dana' });
  world.admin = true;
  world.checks = [];
  world.answers = [];
  world.jiraDown = false;
  world.places = [];
  world.bindings = [];
  world.kvsDown = false;
  world.deleteFails = false;
  world.browsers = new Set([`FERN-22:${ADA}`]);
  world.people = new Map([
    [ADA, { accountId: ADA, accountType: 'atlassian', active: true, displayName: 'Ada' }],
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
    const before = world.store.size;
    expect((await bridge(post(CHECK, 'd'.repeat(64)))).statusCode).toBe(401);
    expect(world.store.size).toBe(before);
  });
  it('refuses everything once no pairing is left', async () => {
    world.secrets.clear();
    expect((await bridge(post(CHECK))).statusCode).toBe(401);
  });
  it('hands a pipeline’s deployment to the deployment service, with no person', async () => {
    const response = await bridge(
      post({
        kind: 'deployment',
        repository: 'acme/app',
        keys: ['FERN-15'],
        accountId: ADA,
        state: 'successful',
        environment: { name: 'production', type: 'production' },
        pipeline: { provider: 'GitHub Actions', name: 'workflow Deploy', runId: 12 },
      }),
    );
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ kind: 'deployment', keys: ['FERN-15'] });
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
});

describe('a person named by a code host', () => {
  // Only a Bitbucket workspace's pairing may name an Atlassian account.
  let viaBitbucket: (body: object) => ReturnType<typeof post>;
  beforeEach(async () => {
    const { made, secret } = await pairBridge({ host: 'bitbucket', scope: 'acme' }, {});
    viaBitbucket = (body) => post(body, secret, { headers: { [BRIDGE_HEADER.pairing]: made.id } });
  });
  it.each([
    ['an active person', ADA, ADA],
    ['an account Jira does not know', '6c20bd9e93f16c33dd8e5fa6', undefined],
    ['a deactivated account', 'gone', undefined],
    ['an app account', 'robot', undefined],
  ])('a check naming %s', async (_label, accountId, kept) => {
    await bridge(viaBitbucket({ ...CHECK, accountId }));
    expect(world.checks[0]?.accountId).toBe(kept);
  });
  it('a check is still made, for nobody, when Jira cannot be asked', async () => {
    world.jiraDown = true;
    expect((await bridge(viaBitbucket(CHECK))).statusCode).toBe(200);
    expect(world.checks[0]?.accountId).toBeUndefined();
  });
  it('records an answer for a person Jira knows and who can see the work item', async () => {
    expect((await bridge(viaBitbucket(ANSWER))).statusCode).toBe(200);
    expect(world.answers).toEqual([{ accountId: ADA, by: { accountId: ADA, name: 'Ada' } }]);
  });
  it.each([
    ['Jira cannot be asked', () => (world.jiraDown = true)],
    ['the person cannot see the work item', () => world.browsers.clear()],
    ['the account is not a person', () => world.people.delete(ADA)],
  ])('refuses an answer when %s, and says to answer in Jira', async (_label, arrange) => {
    arrange();
    const response = await bridge(viaBitbucket(ANSWER));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toMatch(/Answer in Jira, on the Sore Spot panel of FERN-22/);
    expect(world.answers).toHaveLength(0);
  });
  it('refuses an answer that names no person', async () => {
    expect((await bridge(viaBitbucket({ ...ANSWER, accountId: undefined }))).statusCode).toBe(400);
    expect(world.answers).toHaveLength(0);
  });
});

describe('a pairing for one repository', () => {
  const pairAcme = () => pairBridge({ host: 'github', scope: 'Acme/API' }, { name: 'Dana' });

  it('shows its secret once, at an address that names it', async () => {
    const made = await pairAcme();
    expect(made.made).toMatchObject({ host: 'github', scope: 'acme/api', pairedBy: 'Dana' });
    expect(made.url).toBe(`https://abc.hello.atlassian-dev.net/x1/token?pairing=${made.made.id}`);
    expect(made.secret).toMatch(/^[0-9a-f]{64}$/);
    expect(made.shared).toBeDefined();
    expect((await readBridge()).pairings).toHaveLength(1);
  });
  it.each([
    ['the header', (id: string) => ({ headers: { [BRIDGE_HEADER.pairing]: id } })],
    ['the address', (id: string) => ({ query: { pairing: id } })],
    ['the repository alone', () => ({})],
  ])('is found by %s, and speaks for its repository', async (_label, naming) => {
    const { made, secret } = await pairAcme();
    expect((await bridge(post(CHECK, secret, naming(made.id)))).statusCode).toBe(200);
  });
  it('refuses a request it signs that names another repository', async () => {
    const { made, secret } = await pairAcme();
    const response = await bridge(
      post({ ...CHECK, repository: 'acme/web' }, secret, {
        headers: { [BRIDGE_HEADER.pairing]: made.id },
      }),
    );
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toMatch(/acme\/api only, and the request names acme\/web/);
    expect(world.checks).toHaveLength(0);
  });
  it('cannot be passed off as another repository’s pairing', async () => {
    const { secret } = await pairAcme();
    const web = await pairBridge({ host: 'github', scope: 'acme/web' }, {});
    const response = await bridge(
      post({ ...CHECK, repository: 'acme/web' }, secret, {
        headers: { [BRIDGE_HEADER.pairing]: web.made.id },
      }),
    );
    expect(response.statusCode).toBe(401);
  });
  it('renews its secret alone, at the same address, and the old secret stops working', async () => {
    const first = await pairAcme();
    const other = await pairBridge({ host: 'github', scope: 'acme/web' }, {});
    const renewed = await pairAcme();
    expect(renewed.made.id).toBe(first.made.id);
    expect(renewed.url).toBe(first.url);
    expect((await bridge(post(CHECK, first.secret))).statusCode).toBe(401);
    expect((await bridge(post(CHECK, renewed.secret))).statusCode).toBe(200);
    const web = { ...CHECK, repository: 'acme/web' };
    expect((await bridge(post(web, other.secret))).statusCode).toBe(200);
  });
  it('is removed alone; the shared secret and the other pairings keep working', async () => {
    const acme = await pairAcme();
    const other = await pairBridge({ host: 'github', scope: 'acme/web' }, {});
    await unpairBridge(acme.made.id);
    expect((await bridge(post(CHECK, acme.secret))).statusCode).toBe(401);
    expect(
      (await bridge(post({ ...CHECK, repository: 'acme/web' }, other.secret))).statusCode,
    ).toBe(200);
    expect((await bridge(post(CHECK, SECRET))).statusCode).toBe(200);
  });
  it('a Bitbucket workspace speaks for its own repositories only', async () => {
    const { made, secret } = await pairBridge({ host: 'bitbucket', scope: 'acme' }, {});
    const naming = { headers: { [BRIDGE_HEADER.pairing]: made.id } };
    expect((await bridge(post({ kind: 'ping' }, secret, naming))).statusCode).toBe(200);
    expect((await bridge(post(CHECK, secret, naming))).statusCode).toBe(200);
    const elsewhere = { ...CHECK, repository: 'acmecorp/api' };
    expect((await bridge(post(elsewhere, secret, naming))).statusCode).toBe(400);
  });
});

describe('the site-wide secret, paired before scopes existed', () => {
  it('keeps speaking for every repository, with no change on the code host', async () => {
    await pairBridge({ host: 'github', scope: 'acme/api' }, {});
    for (const repository of ['acme/api', 'wikimedia/operations-puppet'])
      expect((await bridge(post({ ...CHECK, repository }))).statusCode).toBe(200);
  });
  it('is shown, and an admin can remove it', async () => {
    expect((await readBridge()).shared).toEqual({
      pairedAt: '2026-12-01T10:00:00.000Z',
      pairedBy: 'Dana',
      publicRepository: true,
    });
    const view = await unpairBridge('shared');
    expect(view).toMatchObject({ paired: false, shared: undefined, pairings: [] });
    expect((await bridge(post(CHECK))).statusCode).toBe(401);
  });
  it('never stands for a person: its check is made for nobody, whatever account it names', async () => {
    expect((await bridge(post(CHECK))).statusCode).toBe(200);
    expect(world.checks[0]?.accountId).toBeUndefined();
  });
  it('cannot answer as a person, even one who can see the work item: the answer is given in Jira', async () => {
    const response = await bridge(post(ANSWER));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toMatch(/Answer in Jira, on the Sore Spot panel of FERN-22/);
    expect(world.answers).toHaveLength(0);
  });
});

describe('two admins at once', () => {
  it('pairing two repositories at the same moment keeps both', async () => {
    await Promise.all([
      pairBridge({ host: 'github', scope: 'acme/api' }, {}),
      pairBridge({ host: 'github', scope: 'acme/web' }, {}),
    ]);
    const scopes = (await readBridge()).pairings.map((pairing) => pairing.scope).sort();
    expect(scopes).toEqual(['acme/api', 'acme/web']);
  });
  it('removing one while pairing another keeps the new one and drops the old', async () => {
    const old = await pairBridge({ host: 'github', scope: 'acme/old' }, {});
    await Promise.all([
      unpairBridge(old.made.id),
      pairBridge({ host: 'github', scope: 'acme/new' }, {}),
    ]);
    expect((await readBridge()).pairings.map((pairing) => pairing.scope)).toEqual(['acme/new']);
  });
});

describe('the pairing lock is released only while it is surely still its holder’s', () => {
  it('a quick change frees the lock at once', async () => {
    await pairBridge({ host: 'github', scope: 'acme/api' }, {});
    expect(world.store.has('bridge-pairings-lock')).toBe(false);
  });
  it('a change that outlived most of the lock’s time leaves it to run out, never deleting another’s', async () => {
    const start = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start);
    // The change takes 26 seconds: the lock may have run out and been taken by another change.
    world.onSecret = () => clock.mockReturnValue(start + 26_000);
    await pairBridge({ host: 'github', scope: 'acme/api' }, {});
    clock.mockRestore();
    expect(world.store.has('bridge-pairings-lock')).toBe(true);
  });
  it('never deletes a lock another change holds', async () => {
    world.onSecret = () => world.store.set('bridge-pairings-lock', 'another');
    await pairBridge({ host: 'github', scope: 'acme/api' }, {});
    expect(world.store.get('bridge-pairings-lock')).toBe('another');
  });
});

describe('who may pair', () => {
  it('only a Jira admin pairs or removes', async () => {
    world.admin = false;
    await expect(pairBridge({ host: 'github', scope: 'acme/api' }, {})).rejects.toThrow(
      /Only a Jira admin/,
    );
    await expect(unpairBridge('shared')).rejects.toThrow(/Only a Jira admin/);
  });
  it.each([
    ['github', 'acme'],
    ['github', 'acme/api/extra'],
    ['bitbucket', 'acme/api'],
    ['gitlab', 'acme/api'],
  ])('refuses %s scope %s', async (host, scope) => {
    await expect(pairBridge({ host: host as 'github', scope }, {})).rejects.toThrow();
  });
});

describe('a scoped pairing is bound to its code host and its repository', () => {
  const FIX_FILES = {
    kind: 'fix_files',
    repository: 'acme/api',
    pullRequestId: 4,
    title: 'FERN-15 fix',
    keys: ['FERN-15'],
    paths: ['a.ts'],
  };
  const github = () => pairBridge({ host: 'github', scope: 'acme/api' }, {});
  const bitbucket = () => pairBridge({ host: 'bitbucket', scope: 'acme' }, {});
  const naming = (id: string) => ({ headers: { [BRIDGE_HEADER.pairing]: id } });

  it('a GitHub pairing never stands for a person: its check is made for nobody', async () => {
    const { made, secret } = await github();
    expect((await bridge(post(CHECK, secret, naming(made.id)))).statusCode).toBe(200);
    expect(world.checks[0]?.accountId).toBeUndefined();
  });
  it('a GitHub pairing cannot answer, whatever account it names', async () => {
    const { made, secret } = await github();
    const response = await bridge(post(ANSWER, secret, naming(made.id)));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toMatch(/pairings do not send an answer/);
    expect(world.answers).toHaveLength(0);
  });
  it('a Bitbucket workspace cannot speak as GitHub, nor report a deployment', async () => {
    const { made, secret } = await bitbucket();
    const asGitHub = await bridge(post({ ...CHECK, host: 'github' }, secret, naming(made.id)));
    expect(asGitHub.statusCode).toBe(400);
    expect(bodyOf(asGitHub).error).toMatch(/says it comes from github/);
    const deployment = await bridge(
      post(
        {
          kind: 'deployment',
          repository: 'acme/api',
          keys: ['FERN-15'],
          state: 'successful',
          environment: { name: 'production', type: 'production' },
          pipeline: { provider: 'Bitbucket', name: 'deploy', runId: 3 },
        },
        secret,
        naming(made.id),
      ),
    );
    expect(deployment.statusCode).toBe(400);
  });
  it('a workspace pairing is not found for a GitHub request by its repository alone', async () => {
    const { secret } = await bitbucket();
    expect((await bridge(post({ ...CHECK, host: 'github' }, secret))).statusCode).toBe(401);
  });
  it('a Bitbucket answer is taken for a sore spot of its own repository', async () => {
    const { made, secret } = await bitbucket();
    world.places = [{ soreSpotId: 's1', repository: 'acme/api', status: 'approved' }];
    const response = await bridge(post({ ...ANSWER, host: 'bitbucket' }, secret, naming(made.id)));
    expect(response.statusCode).toBe(200);
    expect(world.answers).toHaveLength(1);
  });
  it('a Bitbucket answer is refused for a sore spot that names its repository by name alone', async () => {
    const { made, secret } = await bitbucket();
    world.places = [{ soreSpotId: 's1', repository: 'api', status: 'approved' }];
    const response = await bridge(post({ ...ANSWER, host: 'bitbucket' }, secret, naming(made.id)));
    expect(response.statusCode).toBe(400);
    expect(world.answers).toHaveLength(0);
  });
  it('a Bitbucket answer is refused for a sore spot whose files are in another repository', async () => {
    const { made, secret } = await bitbucket();
    world.places = [{ soreSpotId: 's1', repository: 'other/payments', status: 'approved' }];
    const response = await bridge(post(ANSWER, secret, naming(made.id)));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toMatch(/files are in another repository than acme\/api/);
    expect(world.answers).toHaveLength(0);
  });
  it('merged files and past commits go on bound to the pairing’s repository', async () => {
    const { made, secret } = await github();
    await bridge(post(FIX_FILES, secret, naming(made.id)));
    const backfill = {
      kind: 'backfill',
      repository: 'acme/api',
      items: [{ key: 'FERN-15', paths: ['a.ts'], commits: 2 }],
    };
    expect((await bridge(post(backfill, secret, naming(made.id)))).statusCode).toBe(200);
    expect(world.bindings).toEqual([
      { repository: 'acme/api', singleRepository: true },
      { repository: 'acme/api', singleRepository: true },
    ]);
  });
  it('the preflight of past commits’ keys is bound too, and is GitHub’s alone', async () => {
    const { made, secret } = await github();
    const preflight = { kind: 'backfill_keys', repository: 'acme/api', keys: ['FERN-15'] };
    expect((await bridge(post(preflight, secret, naming(made.id)))).statusCode).toBe(200);
    expect(world.bindings).toEqual([{ repository: 'acme/api', singleRepository: true }]);
    const workspace = await bitbucket();
    const fromBitbucket = await bridge(
      post(preflight, workspace.secret, naming(workspace.made.id)),
    );
    expect(fromBitbucket.statusCode).toBe(400);
    expect(bodyOf(fromBitbucket).error).toMatch(/do not send past commits’ keys/);
  });
  it('hits from history are bound the same way, are GitHub’s alone, and name no other repository', async () => {
    const { made, secret } = await github();
    const hits = {
      kind: 'backfill_hits',
      repository: 'acme/api',
      changes: [
        {
          sha: 'a'.repeat(40),
          at: '2026-12-01T00:00:00Z',
          author: 'b'.repeat(64),
          paths: ['a.ts'],
        },
      ],
    };
    expect((await bridge(post(hits, secret, naming(made.id)))).statusCode).toBe(200);
    expect(world.bindings).toEqual([{ repository: 'acme/api', singleRepository: true }]);
    const elsewhere = await bridge(
      post({ ...hits, repository: 'acme/web' }, secret, naming(made.id)),
    );
    expect(elsewhere.statusCode).toBe(400);
    const workspace = await bitbucket();
    const fromBitbucket = await bridge(post(hits, workspace.secret, naming(workspace.made.id)));
    expect(fromBitbucket.statusCode).toBe(400);
    expect(bodyOf(fromBitbucket).error).toMatch(/do not send past commits’ hits/);
    expect(world.bindings).toHaveLength(1);
  });
  it('the shared secret is bound to the repository its request names, and to no one repository', async () => {
    await bridge(post(FIX_FILES));
    expect(world.bindings).toEqual([{ repository: 'acme/api', singleRepository: false }]);
  });
});

describe('a public repository', () => {
  const pairAcme = () => pairBridge({ host: 'github', scope: 'acme/api' }, {});

  it('is what a new pairing is taken to be: its cards say only whom to ask', async () => {
    const { made, secret } = await pairAcme();
    expect(made.publicRepository).toBe(true);
    await bridge(post(CHECK, secret));
    expect(world.checks[0]?.publicRepository).toBe(true);
  });
  it('sends full cards once an admin says the repository is not public', async () => {
    const { made, secret } = await pairAcme();
    const view = await setBridgePublic(made.id, false);
    expect(view.pairings[0]?.publicRepository).toBe(false);
    await bridge(post(CHECK, secret));
    expect(world.checks[0]?.publicRepository).toBe(false);
  });
  it('keeps its setting when its secret is renewed', async () => {
    const { made } = await pairAcme();
    await setBridgePublic(made.id, false);
    expect((await pairAcme()).made.publicRepository).toBe(false);
  });
  it('is private only for the very repository the pairing names', async () => {
    const { made } = await pairAcme();
    await setBridgePublic(made.id, false);
    const signer = {
      kind: 'scoped' as const,
      id: made.id,
      host: 'github' as const,
      scope: 'acme/api',
    };
    expect(await isPublicSigner(signer, 'Acme/API')).toBe(false);
    expect(await isPublicSigner(signer, 'acme/web')).toBe(true);
  });
  it('is public whenever the pairing cannot be read', async () => {
    const { made } = await pairAcme();
    await setBridgePublic(made.id, false);
    world.kvsDown = true;
    const signer = {
      kind: 'scoped' as const,
      id: made.id,
      host: 'github' as const,
      scope: 'acme/api',
    };
    expect(await isPublicSigner(signer, 'acme/api')).toBe(true);
  });
  it('is always so for the site-wide secret, which covers every repository', async () => {
    await expect(setBridgePublic('shared', false)).rejects.toThrow(/covers many repositories/);
    expect((await readBridge()).shared?.publicRepository).toBe(true);
    await bridge(post(CHECK));
    expect(world.checks[0]?.publicRepository).toBe(true);
  });
  it('is always so for a Bitbucket workspace, which covers many repositories', async () => {
    const { made, secret } = await pairBridge({ host: 'bitbucket', scope: 'acme' }, {});
    await expect(setBridgePublic(made.id, false)).rejects.toThrow(/covers many repositories/);
    expect((await readBridge()).pairings[0]?.publicRepository).toBe(true);
    await bridge(post({ ...CHECK, host: 'bitbucket' }, secret));
    expect(world.checks[0]?.publicRepository).toBe(true);
  });
  it('is set by a Jira admin only', async () => {
    const { made } = await pairAcme();
    world.admin = false;
    await expect(setBridgePublic(made.id, false)).rejects.toThrow(/Only a Jira admin/);
  });
});

describe('someone a code host names who is not an Atlassian account', () => {
  const pairAcme = () => pairBridge({ host: 'github', scope: 'acme/api' }, {});

  it('is counted by the login the pull request names, kept only as a hash', async () => {
    const { secret } = await pairAcme();
    await bridge(post({ ...CHECK, login: 'octocat' }, secret));
    expect(world.checks[0]).toMatchObject({ accountId: undefined, externalId: 'github:octocat' });
  });
  it('without a login, is the person behind that pull request’s work item', async () => {
    const { secret } = await pairAcme();
    await bridge(post({ ...CHECK, workItemKey: 'FERN-22' }, secret));
    expect(world.checks[0]?.externalId).toBe('github:acme/api#FERN-22');
  });
  it('takes no login that is not one', async () => {
    const { secret } = await pairAcme();
    await bridge(post({ ...CHECK, login: 'a b<script>' }, secret));
    expect(world.checks[0]?.externalId).toBeUndefined();
  });
  it('is not needed when Jira vouches for an Atlassian account', async () => {
    const { made, secret } = await pairBridge({ host: 'bitbucket', scope: 'acme' }, {});
    const naming = { headers: { [BRIDGE_HEADER.pairing]: made.id } };
    await bridge(post({ ...CHECK, login: 'octocat' }, secret, naming));
    expect(world.checks[0]).toMatchObject({ accountId: ADA });
    expect(world.checks[0]?.externalId).toBeUndefined();
  });
});

describe('a deployment secret of its own', () => {
  const pairAcme = () => pairBridge({ host: 'github', scope: 'acme/api' }, { name: 'Dana' });
  const DEPLOYMENT = {
    kind: 'deployment',
    repository: 'acme/api',
    keys: ['FERN-15'],
    state: 'successful',
    environment: { name: 'production', type: 'production' },
    pipeline: { provider: 'GitHub Actions', name: 'workflow Deploy', runId: 12 },
  };
  const naming = (id: string) => ({ headers: { [BRIDGE_HEADER.pairing]: id } });

  it('a new pairing without one: the check’s secret may not report a deployment', async () => {
    const { made, secret } = await pairAcme();
    const response = await bridge(post(DEPLOYMENT, secret, naming(made.id)));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toMatch(/reports deployments only with a deployment secret/);
    expect((await readBridge()).pairings[0]?.checkSecretDeploys).toBe(false);
  });
  it('unless an admin allowed the check’s secret to report deployments', async () => {
    const { made, secret } = await pairBridge(
      { host: 'github', scope: 'acme/api', allowCheckSecretDeploys: true },
      { name: 'Dana' },
    );
    expect((await bridge(post(DEPLOYMENT, secret, naming(made.id)))).statusCode).toBe(200);
    expect((await readBridge()).pairings[0]?.checkSecretDeploys).toBe(true);
  });
  it('a pairing made before the rule still reports a deployment with its one secret', async () => {
    const { made, secret } = await pairAcme();
    const { readScoped, writeScoped } =
      await import('../../src/backend/services/bridgePairingStore');
    await writeScoped(
      (await readScoped()).map((pairing) => ({ ...pairing, checkSecretDeploys: undefined })),
    );
    expect((await bridge(post(DEPLOYMENT, secret, naming(made.id)))).statusCode).toBe(200);
    // Renewing its secret keeps it as it was.
    const renewed = await pairAcme();
    expect(renewed.made.checkSecretDeploys).toBeUndefined();
  });
  it('is shown once, for the same address, and the Settings page says one is kept', async () => {
    const { made, url } = await pairAcme();
    const issued = await issueDeploySecret(made.id, { name: 'Dana' });
    expect(issued.deploySecret).toMatch(/^[0-9a-f]{64}$/);
    expect(issued.url).toBe(url);
    expect(issued.made.deploySecretAt).toBeDefined();
    expect((await readBridge()).pairings[0]?.deploySecretAt).toBe(issued.made.deploySecretAt);
  });
  it('once made, only it reports a deployment: the check’s secret is refused for one', async () => {
    const { made, secret } = await pairAcme();
    const { deploySecret } = await issueDeploySecret(made.id, {});
    const withCheckSecret = await bridge(post(DEPLOYMENT, secret, naming(made.id)));
    expect(withCheckSecret.statusCode).toBe(400);
    expect(bodyOf(withCheckSecret).error).toMatch(
      /has a deployment secret of its own: a deployment signed with the secret the checks use is refused/,
    );
    const signed = await bridge(post(DEPLOYMENT, deploySecret, naming(made.id)));
    expect(signed.statusCode).toBe(200);
    const found = { ...DEPLOYMENT, pipeline: { ...DEPLOYMENT.pipeline, runId: 13 } };
    expect((await bridge(post(found, deploySecret))).statusCode).toBe(200);
  });
  it('reports deployments and nothing else', async () => {
    const { made, secret } = await pairAcme();
    const { deploySecret } = await issueDeploySecret(made.id, {});
    const check = await bridge(post(CHECK, deploySecret, naming(made.id)));
    expect(check.statusCode).toBe(400);
    expect(bodyOf(check).error).toMatch(/reports deployments only/);
    expect(world.checks).toHaveLength(0);
    expect((await bridge(post({ kind: 'ping' }, deploySecret, naming(made.id)))).statusCode).toBe(
      200,
    );
    expect((await bridge(post(CHECK, secret, naming(made.id)))).statusCode).toBe(200);
  });
  it('is held to the pairing’s repository, like its other secret', async () => {
    const { made } = await pairAcme();
    const { deploySecret } = await issueDeploySecret(made.id, {});
    const elsewhere = { ...DEPLOYMENT, repository: 'acme/web' };
    const response = await bridge(post(elsewhere, deploySecret, naming(made.id)));
    expect(response.statusCode).toBe(400);
  });
  it('a new one replaces the old; renewing the check’s secret keeps it', async () => {
    const { made } = await pairAcme();
    const first = await issueDeploySecret(made.id, {});
    const second = await issueDeploySecret(made.id, {});
    expect((await bridge(post(DEPLOYMENT, first.deploySecret, naming(made.id)))).statusCode).toBe(
      401,
    );
    await pairAcme();
    expect((await readBridge()).pairings[0]?.deploySecretAt).toBeDefined();
    expect((await bridge(post(DEPLOYMENT, second.deploySecret, naming(made.id)))).statusCode).toBe(
      200,
    );
  });
  it('goes with its pairing when the pairing is removed', async () => {
    const { made } = await pairAcme();
    const { deploySecret } = await issueDeploySecret(made.id, {});
    await unpairBridge(made.id);
    expect(world.secrets.has(`bridge-deploy-secret:${made.id}`)).toBe(false);
    expect((await bridge(post(DEPLOYMENT, deploySecret, naming(made.id)))).statusCode).toBe(401);
  });
  it('nor past a new pairing that waits for one', async () => {
    await pairAcme();
    const shared = await bridge(post(DEPLOYMENT));
    expect(shared.statusCode).toBe(400);
    expect(bodyOf(shared).error).toMatch(/reports deployments only with a deployment secret/);
  });
  it('the old shared secret cannot report a deployment past it', async () => {
    const { made } = await pairAcme();
    await issueDeploySecret(made.id, {});
    const shared = await bridge(post(DEPLOYMENT));
    expect(shared.statusCode).toBe(400);
    expect(bodyOf(shared).error).toMatch(/reports deployments only with a deployment secret/);
    const named = await bridge(post({ ...DEPLOYMENT, host: 'bitbucket' }, SECRET, naming(made.id)));
    expect(named.statusCode).toBe(400);
    const elsewhere = { ...DEPLOYMENT, repository: 'acme/web' };
    expect((await bridge(post(elsewhere))).statusCode).toBe(200);
  });
  it.each([
    'acme/api.git',
    'acme/api/',
    'acme//api',
    'https://github.com/acme/api',
    'git@github.com:acme/api.git',
    'Acme/API',
  ])('the shared secret cannot pass it by spelling the repository %s', async (repository) => {
    const { made } = await pairAcme();
    await issueDeploySecret(made.id, {});
    const response = await bridge(post({ ...DEPLOYMENT, repository }));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toMatch(/reports deployments only with a deployment secret/);
  });
  it('the deployment secret reports its repository however it is spelled', async () => {
    const { made } = await pairAcme();
    const { deploySecret } = await issueDeploySecret(made.id, {});
    const spelled = { ...DEPLOYMENT, repository: 'https://github.com/acme/api.git' };
    expect((await bridge(post(spelled, deploySecret, naming(made.id)))).statusCode).toBe(200);
  });
  it('a deployment secret that cannot be read refuses deployments, never falls back', async () => {
    const { made, secret } = await pairAcme();
    await issueDeploySecret(made.id, {});
    world.secrets.delete(`bridge-deploy-secret:${made.id}`);
    const response = await bridge(post(DEPLOYMENT, secret, naming(made.id)));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toMatch(/has a deployment secret of its own/);
  });
  it('a removal that fails half way leaves no pairing to reach its secrets', async () => {
    const { made, secret } = await pairAcme();
    await issueDeploySecret(made.id, {});
    world.deleteFails = true;
    await expect(unpairBridge(made.id)).rejects.toThrow();
    expect((await readBridge()).pairings).toHaveLength(0);
    world.deleteFails = false;
    expect((await bridge(post(CHECK, secret, naming(made.id)))).statusCode).toBe(401);
  });
  it('is made by a Jira admin, for a GitHub repository only', async () => {
    const { made } = await pairAcme();
    const workspace = await pairBridge({ host: 'bitbucket', scope: 'acme' }, {});
    await expect(issueDeploySecret(workspace.made.id, {})).rejects.toThrow(
      /Only a GitHub repository reports deployments/,
    );
    await expect(issueDeploySecret('0123456789abcdef', {})).rejects.toThrow(/already removed/);
    world.admin = false;
    await expect(issueDeploySecret(made.id, {})).rejects.toThrow(/Only a Jira admin/);
  });
});
