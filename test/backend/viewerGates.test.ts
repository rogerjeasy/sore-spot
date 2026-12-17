/**
 * Two ways in that read as the app: an agent asking what an incident left unfinished, and a
 * follow-up's page opened by id. Both show nothing to whoever may not open it in Jira.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const jira = vi.hoisted(() => ({
  visible: new Set<string>(),
  soreSpot: undefined as unknown,
  item: undefined as unknown,
}));

vi.mock('../../src/backend/jira/issues', () => ({
  searchIssues: async (jql: string) => {
    const ids = /id in \(([^)]*)\)/.exec(jql)?.[1]?.split(', ') ?? [];
    return ids.filter((id) => jira.visible.has(id)).map((id) => ({ id }));
  },
}));
vi.mock('../../src/backend/surfaces/setup', () => ({ ensureReady: async () => undefined }));
vi.mock('../../src/backend/clock', () => ({ setClock: async () => undefined }));
vi.mock('../../src/backend/store/support/settings', () => ({ readSettings: async () => ({}) }));
vi.mock('../../src/backend/sample/status', () => ({ sampleWorldFor: async () => undefined }));
vi.mock('../../src/backend/services/fixFiles', () => ({
  findSoreSpotOfIncident: async () => jira.soreSpot,
  reportFixFiles: async () => undefined,
}));
vi.mock('../../src/backend/services/reviewView', () => ({
  readReview: async () => ({ world: 'real', story: 'the whole story' }),
}));
vi.mock('../../src/backend/surfaces/actionText', () => ({
  renderUnfinished: (review: { story: string }) => review.story,
  renderAnswered: () => '',
  renderFixFiles: () => '',
  renderPressure: () => '',
  renderWaiting: () => '',
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItem: async () => jira.item,
}));
vi.mock('../../src/backend/services/pressurePanel', () => ({
  readPressurePanel: async (item: { title: string }) => ({ title: item.title }),
}));

const { unfinishedFromIncident } = await import('../../src/backend/surfaces/actions');
const { readFollowUpPage } = await import('../../src/backend/services/followUpPage');

const soreSpot = (audience: 'shared' | 'limited') => ({
  id: 's1',
  incidentId: '1',
  incidentKey: 'INC-1',
  team: 'Payments',
  audience,
});

const ask = () => unfinishedFromIncident({ incident: 'INC-1' }, {});

beforeEach(() => {
  jira.visible = new Set();
  jira.soreSpot = undefined;
  jira.item = undefined;
});

describe('unfinished-from-incident', () => {
  for (const audience of ['shared', 'limited'] as const) {
    it(`a ${audience} incident the caller may not open: as if none were recorded`, async () => {
      const none = await ask();
      jira.soreSpot = soreSpot(audience);
      const hidden = await ask();
      expect(hidden).toBe(none);
      expect(hidden).toContain('No sore spot is recorded for INC-1.');
      expect(hidden).not.toContain('Payments');
    });

    it(`a ${audience} incident the caller may open: its story`, async () => {
      jira.soreSpot = soreSpot(audience);
      jira.visible = new Set(['1']);
      expect(await ask()).toBe('the whole story');
    });
  }
});

describe('a follow-up page opened by id', () => {
  it('shows nothing of a follow-up the viewer may not open', async () => {
    jira.item = { id: '900', title: 'Secret fix' };
    expect(await readFollowUpPage('900')).toBeUndefined();
  });

  it('shows the follow-up the viewer may open', async () => {
    jira.item = { id: '900', title: 'Secret fix' };
    jira.visible = new Set(['900']);
    expect(await readFollowUpPage('900')).toEqual({ title: 'Secret fix' });
  });

  it('a work item Sore Spot does not follow: nothing', async () => {
    jira.visible = new Set(['900']);
    expect(await readFollowUpPage('900')).toBeUndefined();
  });
});
