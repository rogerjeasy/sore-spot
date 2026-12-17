/**
 * The collapsed panel's lozenge, read from Sore Spot's own rows as the app. It names a
 * follow-up's key only where the sore spot is shared within the site.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = {
  soreSpots: [] as Array<Record<string, unknown>>,
  roles: [] as Array<Record<string, unknown>>,
  touches: [] as Array<Record<string, unknown>>,
  answers: [] as Array<Record<string, unknown>>,
  waiting: [] as Array<Record<string, unknown>>,
  followUps: [] as Array<Record<string, unknown>>,
};

const spot = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  state: 'open',
  audience: 'shared',
  priorityName: 'Highest',
  severity: 'Highest',
  world: 'real',
  ...extra,
});

vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({
    priorityOrder: ['Highest', 'High', 'Medium', 'Low'],
    answerLevels: 2,
    confirmLevels: 1,
    handsOffLevels: 0,
  }),
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpotByIncident: async (id: string) =>
    state.soreSpots.find((each) => each.incidentId === id),
  findSoreSpots: async (ids: string[]) =>
    state.soreSpots.filter((each) => ids.includes(each.id as string)),
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  listRolesOfWorkItems: async () => state.roles,
  findWorkItems: async (ids: string[]) => ids.map((id) => ({ id, itemKey: `WMR-${id}` })),
}));
vi.mock('../../src/backend/store/ledger/touches', () => ({
  touchesOfChange: async () => state.touches,
}));
vi.mock('../../src/backend/store/ledger/answers', () => ({
  currentAnswersOfChange: async () => state.answers,
}));
vi.mock('../../src/backend/store/ledger/waiting', () => ({
  listWaitingOf: async () => state.waiting,
}));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () => state.followUps,
}));

const { panelStatusOf } = await import('../../src/backend/services/panelStatus');

const label = async () => (await panelStatusOf('27')).status?.value.label;

beforeEach(() => {
  for (const list of Object.values(state)) list.length = 0;
});

describe('the collapsed panel’s lozenge', () => {
  it('shows nothing on work Sore Spot knows nothing about', async () => {
    expect(await panelStatusOf('27')).toEqual({});
  });

  it('asks for an answer when a change of this work touched an open sore spot and gave none', async () => {
    state.soreSpots.push(spot('s1'), spot('s2'));
    state.touches.push({ soreSpotId: 's1' }, { soreSpotId: 's2' });
    expect(await label()).toBe('Answer needed');
    state.answers.push({ soreSpotId: 's1' }, { soreSpotId: 's2' });
    expect(await label()).toBe('Open: 2 sore spots');
  });

  it('names the follow-up waited on, unless its sore spot is limited', async () => {
    state.soreSpots.push(spot('s1'));
    state.waiting.push({ followUpId: '6', soreSpotId: 's1' });
    expect(await label()).toBe('Waiting on WMR-6');
    state.soreSpots[0] = spot('s1', { audience: 'limited' });
    expect(await label()).toBe('Waiting on a follow-up');
  });

  it('says a follow-up done in Jira is not deployed yet', async () => {
    state.soreSpots.push(spot('s1'));
    state.roles.push({ role: 'follow_up', soreSpotId: 's1', workItemId: '27' });
    state.followUps.push({
      item: { id: '27', statusCategory: 'done', declined: false },
      evaluation: { counts: false },
    });
    expect(await label()).toBe('Done, not deployed');
  });

  it('says healed only for its own sore spots, not for one it merely touched', async () => {
    state.soreSpots.push(spot('s1', { state: 'healed' }));
    state.touches.push({ soreSpotId: 's1' });
    expect(await label()).toBeUndefined();
    state.roles.push({ role: 'follow_up', soreSpotId: 's1', workItemId: '27' });
    expect(await label()).toBe('Healed');
  });
});
