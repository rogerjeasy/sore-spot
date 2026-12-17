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
  confirmations: [] as Array<Record<string, unknown>>,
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
  confirmationsOf: async (ids: string[]) =>
    state.confirmations.filter((row) => ids.includes(row.answerId as string)),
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
    state.answers.push({ id: 'a1', soreSpotId: 's1' }, { id: 'a2', soreSpotId: 's2' });
    expect(await label()).toBe('Answered · 2 open');
  });

  it('waits for a person where an agent’s answer needs confirming', async () => {
    state.soreSpots.push(spot('s1'));
    state.touches.push({ soreSpotId: 's1' });
    state.answers.push({
      id: 'a1',
      soreSpotId: 's1',
      actorKind: 'agent',
      neededConfirmation: true,
    });
    expect(await label()).toBe('To confirm');
    state.confirmations.push({ answerId: 'a1' });
    expect(await label()).toBe('Answered · 1 open');
  });

  it('leads with a shipped follow-up, then counts other incidents’ open sore spots (WMR-6)', async () => {
    state.soreSpots.push(spot('own', { state: 'healed' }), spot('other'));
    state.roles.push({ role: 'follow_up', soreSpotId: 'own', workItemId: '27' });
    state.followUps.push({
      item: { id: '27', statusCategory: 'done', declined: false },
      evaluation: { counts: true },
    });
    state.touches.push({ soreSpotId: 'own' }, { soreSpotId: 'other' });
    state.answers.push({ id: 'a1', soreSpotId: 'other' });
    expect(await label()).toBe('Shipped · 1 other open');
  });

  it('says not deployed on a follow-up still to ship, whatever else it touched', async () => {
    state.soreSpots.push(spot('own'), spot('other'));
    state.roles.push({ role: 'follow_up', soreSpotId: 'own', workItemId: '27' });
    state.followUps.push({
      item: { id: '27', statusCategory: 'indeterminate', declined: false },
      evaluation: { counts: false },
    });
    state.touches.push({ soreSpotId: 'other' });
    expect(await label()).toBe('Not deployed');
  });

  it('leads with an incident’s own sore spot', async () => {
    state.soreSpots.push(spot('own', { incidentId: '27', state: 'proposed' }));
    expect(await label()).toBe('To review');
    state.soreSpots[0] = spot('own', { incidentId: '27', state: 'open' });
    expect(await label()).toBe('Sore spot');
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
    state.followUps.push({
      item: { id: '27', statusCategory: 'done', declined: false },
      evaluation: { counts: true },
    });
    expect(await label()).toBe('Shipped');
  });
});
