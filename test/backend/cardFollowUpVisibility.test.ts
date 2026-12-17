/**
 * A card's follow-up lines pass the same viewer gate as the pressure board: a follow-up the
 * viewer may not open in Jira is never named, only counted ("and 1 follow-up you cannot open").
 * A failed search names none. A public pull request comment, read as the app, never names a
 * follow-up that carries a security level.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardRequest } from '../../src/backend/services/cards';
import type { SoreSpotWithState } from '../../src/backend/store/rows';
import { renderForAgent } from '../../src/shared/agentText';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';
import type { CheckResult } from '../../src/shared/views/card';

const jira = vi.hoisted(() => ({
  /** Work items the viewer may open. */
  visible: new Set<string>(),
  /** Work items with a security level. */
  secured: new Set<string>(),
  fail: false,
  searches: [] as string[],
  /** The sore spot's fix, a work item of its own. */
  fix: false,
}));

vi.mock('../../src/backend/jira/issues', () => ({
  searchIssues: async (jql: string, options: { as: string }) => {
    jira.searches.push(`${options.as}: ${jql}`);
    if (jira.fail) throw new Error('Jira is down');
    const ids = /(?:id|issue) in \(([^)]*)\)/.exec(jql)?.[1]?.split(', ') ?? [];
    const found = options.as === 'user' ? ids.filter((id) => jira.visible.has(id)) : ids;
    return found.map((id) => ({ id, hasSecurityLevel: jira.secured.has(id) }));
  },
}));
vi.mock('../../src/backend/store/catalogue/cards', () => ({ approvedCards: async () => [] }));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({ listEntriesOf: async () => [] }));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({ findSoreSpots: async () => [] }));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItems: async (ids: string[]) =>
    ids.includes('13')
      ? [{ id: '13', itemKey: 'OPS-13', title: 'Patch the leaked signing service' }]
      : [],
  listRolesOf: async () =>
    jira.fix ? [{ soreSpotId: 'a', workItemId: '13', role: 'fix', status: 'approved' }] : [],
  listRolesOfWorkItems: async () => [],
}));
vi.mock('../../src/backend/services/acceptanceTerms', () => ({
  readAcceptance: async () => undefined,
}));
vi.mock('../../src/backend/services/healedBefore', () => ({
  healedBeforeOf: async () => new Map(),
}));
vi.mock('../../src/backend/services/pressure', () => ({
  loadPressure: async (world: string) => ({ world, rows: [] }),
}));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () =>
    ['11', '12'].map((id) => ({
      soreSpotId: 'a',
      role: { soreSpotId: 'a', workItemId: id, role: 'follow_up' },
      item: {
        id,
        itemKey: `OPS-${id}`,
        title: id === '12' ? 'Rotate the leaked signing key' : 'Add a retry guard',
        statusCategory: 'todo',
        declined: false,
        createdAt: '2026-10-01T00:00:00.000Z',
        assigneeAccountId: `p${id}`,
        assigneeName: `Person ${id}`,
        world: 'real',
      },
      evaluation: { counts: false, verdict: 'not_done', hasCode: true },
    })),
}));

const { buildCards } = await import('../../src/backend/services/cards');
const SETTINGS = DEFAULT_SETTINGS as never;

const soreSpot = {
  id: 'a',
  incidentId: '1',
  incidentKey: 'INC-1',
  incidentTitle: 'Bills sent twice',
  occurredAt: '2026-10-01T00:00:00.000Z',
  team: 'Payments',
  audience: 'shared',
  world: 'real',
  state: 'open',
} as SoreSpotWithState;

const request = (change: Partial<CardRequest> = {}): CardRequest => ({
  soreSpot,
  entries: [],
  form: 'full',
  asked: 'answer',
  ...change,
});

const result = (cards: CheckResult['cards']): CheckResult => ({
  outcome: 'answer_needed',
  cards,
  moreCount: 0,
  rehearsal: false,
  matchedByPathOnly: false,
});

beforeEach(() => {
  jira.visible = new Set(['1', '11']);
  jira.secured = new Set();
  jira.fail = false;
  jira.searches = [];
  jira.fix = false;
});

describe('a card shown to a person', () => {
  it('names only the follow-ups they may open, and counts the rest without naming them', async () => {
    const [card] = await buildCards([request()], SETTINGS, { viewer: true });
    expect(card?.story?.stillOpen.map((line) => line.key)).toEqual(['OPS-11']);
    expect(card?.story?.hiddenFollowUps).toBe(1);
    const text = renderForAgent(result([card!]));
    expect(text).toContain('And 1 follow-up you cannot open.');
    expect(text).not.toContain('OPS-12');
    expect(text).not.toContain('leaked signing key');
    expect(text).not.toContain('Person 12');
    expect(jira.searches.some((search) => search.startsWith('user:'))).toBe(true);
  });

  it('a failed search names no follow-up', async () => {
    jira.fail = true;
    const [card] = await buildCards([request()], SETTINGS, { viewer: true });
    expect(card?.story?.stillOpen).toEqual([]);
    expect(card?.story?.hiddenFollowUps).toBe(2);
  });

  it('with no person looking, as for a code host, every follow-up is listed', async () => {
    const [card] = await buildCards([request()], SETTINGS);
    expect(card?.story?.stillOpen.map((line) => line.key)).toEqual(['OPS-11', 'OPS-12']);
    expect(card?.story?.hiddenFollowUps).toBeUndefined();
  });

  it('with no person looking, a follow-up with a security level is counted, never named', async () => {
    jira.secured = new Set(['12']);
    const [card] = await buildCards([request()], SETTINGS);
    expect(card?.story?.stillOpen.map((line) => line.key)).toEqual(['OPS-11']);
    expect(card?.story?.hiddenFollowUps).toBe(1);
    const text = renderForAgent(result([card!]));
    expect(text).not.toContain('OPS-12');
    expect(text).not.toContain('leaked signing key');
  });

  it('with no person looking, a failed read names no follow-up', async () => {
    jira.fail = true;
    const [card] = await buildCards([request()], SETTINGS);
    expect(card?.story?.stillOpen).toEqual([]);
    expect(card?.story?.hiddenFollowUps).toBe(2);
  });
});

describe('the sore spot’s fix', () => {
  beforeEach(() => {
    jira.fix = true;
  });

  it('is named to a person who may open it', async () => {
    jira.visible.add('13');
    const [card] = await buildCards([request()], SETTINGS, { viewer: true });
    expect(card?.story?.fix?.key).toBe('OPS-13');
  });

  it('is not named to a person who may not open it', async () => {
    const [card] = await buildCards([request()], SETTINGS, { viewer: true });
    expect(card?.story?.fix).toBeUndefined();
  });

  it('with no person looking, is named only without a security level', async () => {
    const [open] = await buildCards([request()], SETTINGS);
    expect(open?.story?.fix?.key).toBe('OPS-13');
    jira.secured = new Set(['13']);
    const [secured] = await buildCards([request()], SETTINGS);
    expect(secured?.story?.fix).toBeUndefined();
  });
});

describe('a public pull request comment', () => {
  const restricted = request({ form: 'restricted', publicShareable: true });

  it('names an unfinished follow-up by key and status', async () => {
    const [card] = await buildCards([restricted], SETTINGS);
    expect(card?.inPublic?.followUps.map((each) => each.key)).toEqual(['OPS-11', 'OPS-12']);
  });

  it('never names a follow-up with a security level', async () => {
    jira.secured = new Set(['12']);
    const [card] = await buildCards([restricted], SETTINGS);
    expect(card?.inPublic?.followUps.map((each) => each.key)).toEqual(['OPS-11']);
    expect(card?.inPublic?.unnamedFollowUps).toBe(1);
  });

  it('names none when Jira cannot say which carry a security level', async () => {
    jira.fail = true;
    const [card] = await buildCards([restricted], SETTINGS);
    expect(card?.inPublic?.followUps).toEqual([]);
    expect(card?.inPublic?.unnamedFollowUps).toBe(2);
  });
});
