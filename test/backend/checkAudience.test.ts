/** A check's cards follow the same audience rule as every other screen. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoreSpotWithState } from '../../src/backend/store/rows';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';

const jira = vi.hoisted(() => ({
  visible: new Set<string>(),
  searches: [] as string[],
  single: [] as string[],
  found: [] as { soreSpot: unknown; entries: []; isCure: boolean; planningOnly: boolean }[],
  healed: [] as unknown[],
  options: [] as unknown[],
}));

vi.mock('../../src/backend/store/ledger/touches', () => ({ placesTouched: async () => [] }));
vi.mock('../../src/backend/jira/issues', () => ({
  searchIssues: async (jql: string, options: { as: string }) => {
    jira.searches.push(`${options.as}: ${jql}`);
    const ids = /id in \(([^)]*)\)/.exec(jql)?.[1]?.split(', ') ?? [];
    return ids.filter((id) => jira.visible.has(id)).map((id) => ({ id }));
  },
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({
  incidentAccess: async (id: string) => {
    jira.single.push(id);
    return 'unknown';
  },
}));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => DEFAULT_SETTINGS,
}));
vi.mock('../../src/backend/store/ledger/answers', () => ({
  currentAnswersOfChange: async () => [],
}));
vi.mock('../../src/backend/services/answerViews', () => ({ toAnswerViews: async () => new Map() }));
vi.mock('../../src/backend/services/changes', () => ({ changeKeyOf: (id: string) => id }));
vi.mock('../../src/backend/services/checkMatch', () => ({
  findTouched: async () => ({ found: jira.found, healed: jira.healed, matchedByPathOnly: false }),
}));
vi.mock('../../src/backend/services/refs', () => ({
  toWorkItemRef: () => undefined,
  toRelatedIncident: (soreSpot: { incidentKey: string; incidentTitle: string }) => ({
    key: soreSpot.incidentKey,
    title: soreSpot.incidentTitle,
  }),
}));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () => [],
  bySoreSpot: () => new Map(),
}));
vi.mock('../../src/backend/services/stopgaps', () => ({ findCleanup: async () => undefined }));
vi.mock('../../src/backend/sample/status', () => ({ loadedSampleWorld: async () => 'wikimedia' }));
vi.mock('../../src/backend/services/touches', () => ({ recordTouches: async () => undefined }));
vi.mock('../../src/backend/services/workItems', () => ({ nameWorkItem: async () => undefined }));
vi.mock('../../src/backend/services/cards', () => ({
  buildCards: async (
    requests: { soreSpot: { id: string }; form: string; publicShareable?: boolean }[],
    _s: unknown,
    options: unknown,
  ) => {
    jira.options.push(options);
    return requests.map((request) => ({
      soreSpotId: request.soreSpot.id,
      form: request.form,
      ...(request.publicShareable ? { publicShareable: true } : {}),
    }));
  },
}));

const { check, hasViewer } = await import('../../src/backend/services/check');

const soreSpot = (
  id: string,
  incidentId: string,
  audience: 'shared' | 'limited',
  world: 'real' | 'sample' = 'real',
): SoreSpotWithState => ({
  id,
  incidentId,
  incidentKey: `INC-${incidentId}`,
  incidentTitle: 'Bills sent twice',
  projectKey: 'INC',
  priorityName: 'High',
  isMajor: false,
  hasSecurityLevel: audience === 'limited',
  occurredAt: '2026-10-01T00:00:00.000Z',
  team: 'Payments',
  audience,
  world,
  origin: 'scan',
  createdAt: '2026-10-02T00:00:00.000Z',
  state: 'open',
  stateAt: '2026-10-03T00:00:00.000Z',
});

const touching = (...soreSpots: SoreSpotWithState[]) =>
  soreSpots.map((each) => ({
    soreSpot: each,
    entries: [] as [],
    isCure: false,
    planningOnly: false,
  }));

const person = {
  actor: { kind: 'person' as const },
  surface: 'check_screen' as const,
  paths: ['a.py'],
};

beforeEach(() => {
  Object.assign(jira, {
    visible: new Set(),
    searches: [],
    single: [],
    found: [],
    healed: [],
    options: [],
  });
});

const formsOf = (cards: unknown[]) =>
  Object.fromEntries(
    (cards as { soreSpotId: string; form: string }[]).map((c) => [c.soreSpotId, c.form]),
  );

describe('check: the cards a viewer sees', () => {
  it('shows a shared incident the viewer cannot open as a restricted card', async () => {
    jira.visible = new Set(['1']);
    jira.found = touching(soreSpot('a', '1', 'shared'), soreSpot('b', '2', 'shared'));
    const result = await check({ ...person, readers: ['user'] });
    expect(formsOf(result.cards)).toEqual({ a: 'full', b: 'restricted' });
  });

  it('asks Jira once for all the cards, as the viewer', async () => {
    jira.visible = new Set(['1', '2', '3']);
    jira.found = touching(
      soreSpot('a', '1', 'shared'),
      soreSpot('b', '2', 'limited'),
      soreSpot('c', '3', 'shared'),
    );
    const result = await check({ ...person, readers: ['user'] });
    expect(jira.searches).toEqual(['user: id in (1, 2, 3)']);
    expect(jira.single).toEqual([]);
    expect(formsOf(result.cards)).toEqual({ a: 'full', b: 'full', c: 'full' });
    expect(jira.options).toEqual([{ viewer: true }]);
  });

  it('keeps a limited sample card restricted, as its story says', async () => {
    jira.visible = new Set(['1']);
    jira.found = touching(soreSpot('a', '1', 'limited', 'sample'));
    const result = await check({ ...person, readers: ['user'] });
    expect(formsOf(result.cards)).toEqual({ a: 'restricted' });
    expect(result.sample).toEqual({ world: 'wikimedia' });
  });

  it('without a viewer, a shared card speaks and a limited one is restricted, asking nothing', async () => {
    jira.found = touching(soreSpot('a', '1', 'shared'), soreSpot('b', '2', 'limited'));
    const result = await check({ ...person, readers: ['app'], publicOnly: true });
    expect(formsOf(result.cards)).toEqual({ a: 'full', b: 'restricted' });
    expect(jira.searches).toEqual([]);
    expect(jira.options).toEqual([{ viewer: false }]);
  });

  it('in a public repository, every card says only whom to ask, shared or not', async () => {
    jira.found = touching(soreSpot('a', '1', 'shared'), soreSpot('b', '2', 'limited'));
    const result = await check({
      ...person,
      readers: ['app'],
      publicOnly: true,
      publicRepository: true,
    });
    expect(formsOf(result.cards)).toEqual({ a: 'restricted', b: 'restricted' });
  });

  it('in a public repository, only a card shown in full elsewhere may still name its files', async () => {
    jira.found = touching(soreSpot('a', '1', 'shared'), soreSpot('b', '2', 'limited'));
    const result = await check({
      ...person,
      readers: ['app'],
      publicOnly: true,
      publicRepository: true,
    });
    const shareable = (result.cards as { soreSpotId: string; publicShareable?: boolean }[])
      .filter((card) => card.publicShareable)
      .map((card) => card.soreSpotId);
    expect(shareable).toEqual(['a']);
  });

  it('has a viewer only when a person reads and the result is not written for everyone', () => {
    expect(hasViewer({ readers: ['user'] })).toBe(true);
    expect(hasViewer({ readers: ['user', 'app'] })).toBe(true);
    expect(hasViewer({ readers: ['app'] })).toBe(false);
    expect(hasViewer({ readers: ['user'], publicOnly: true })).toBe(false);
  });
});

describe('check: a healed sore spot on the same places', () => {
  const healedSpot = (id: string, incidentId: string, audience: 'shared' | 'limited') => ({
    ...soreSpot(id, incidentId, audience),
    state: 'healed' as const,
    stateAt: new Date(Date.now() - 86_400_000).toISOString(),
    stopgap: 'The guard in payment_retry.py',
  });

  it('is named in full only to a viewer who may open its incident, in the same search', async () => {
    jira.visible = new Set(['1']);
    jira.found = touching(soreSpot('a', '3', 'shared'));
    jira.healed = [healedSpot('h1', '1', 'shared'), healedSpot('h2', '2', 'shared')];
    const result = await check({ ...person, readers: ['user'] });
    expect(jira.searches).toEqual(['user: id in (3, 1, 2)']);
    const forms = Object.fromEntries((result.healed ?? []).map((n) => [n.soreSpotId, n.form]));
    expect(forms).toEqual({ h1: 'full', h2: 'restricted' });
    const restricted = result.healed?.find((note) => note.soreSpotId === 'h2');
    expect(restricted?.story).toBeUndefined();
    expect(result.healed?.find((note) => note.soreSpotId === 'h1')?.story?.stopgap).toBe(
      'The guard in payment_retry.py',
    );
  });

  it('leaves the outcome alone and records nothing', async () => {
    jira.healed = [healedSpot('h1', '1', 'shared')];
    const result = await check({ ...person, readers: ['app'], publicOnly: true });
    expect(result.outcome).toBe('nothing');
    expect(result.cards).toEqual([]);
    expect(result.healed?.[0]?.form).toBe('full');
  });

  it('keeps a limited healing restricted where everyone reads the result', async () => {
    jira.healed = [healedSpot('h1', '1', 'limited')];
    const result = await check({ ...person, readers: ['app'], publicOnly: true });
    expect(result.healed?.[0]).toEqual({ soreSpotId: 'h1', form: 'restricted', team: 'Payments' });
  });

  it('does not name, or ask Jira about, a healing older than the window', async () => {
    jira.healed = [{ ...healedSpot('h1', '1', 'shared'), stateAt: '2025-01-01T00:00:00.000Z' }];
    const result = await check({ ...person, readers: ['user'] });
    expect(jira.searches).toEqual([]);
    expect(result.healed).toBeUndefined();
  });

  it('says nothing of a healing when there is none', async () => {
    const result = await check({ ...person, readers: ['user'] });
    expect(result.healed).toBeUndefined();
  });
});
