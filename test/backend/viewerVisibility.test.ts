/**
 * Nothing reaches a viewer that Jira would not show them: the board's rows, the gadget and
 * the agent tools list only follow-ups and waiting work the viewer may open, and an agent's
 * work item is never read by the app in place of a person Jira refused.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const jira = vi.hoisted(() => ({
  visible: new Set<string>(),
  searches: [] as string[],
  failSearch: false,
  reads: [] as string[],
  userRead: 'refused' as 'refused' | 'unusable' | 'down' | 'found',
}));

vi.mock('../../src/backend/jira/issues', () => ({
  searchIssues: async (jql: string, options: { as: string; limit: number }) => {
    jira.searches.push(`${options.as}: ${jql}`);
    if (jira.failSearch) throw new Error('Jira is down');
    const ids = /(?:id|issue) in \(([^)]*)\)/.exec(jql)?.[1]?.split(', ') ?? [];
    return ids.filter((id) => jira.visible.has(id)).map((id) => ({ id }));
  },
}));

vi.mock('../../src/backend/jira/recordReader', () => ({
  readRecord: async (key: string, _settings: unknown, as: string) => {
    jira.reads.push(`${as}: ${key}`);
    if (as === 'user' && jira.userRead === 'unusable') throw new Error('no person here');
    if (as === 'user' && jira.userRead === 'refused') return undefined;
    if (as === 'user' && jira.userRead === 'down') throw new JiraError(503, 'GET', 'down');
    return { id: '900', key, services: [] };
  },
  toWorkItemRow: () => ({ id: '900', world: 'real' }),
}));
const { JiraError } = await import('../../src/backend/jira/client');

vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItem: async () => undefined,
  saveWorkItem: async () => undefined,
}));

import { visibleToViewer } from '../../src/backend/services/readers';
import { nameWorkItem, UserError } from '../../src/backend/services/workItems';
import { findDeployed } from '../../src/backend/jira/deployments';

const followUp = (id: string) => ({ item: { id } });
const waiting = (workItemId: string, followUpId: string) => ({ workItemId, followUpId });
const settings = {} as never;

beforeEach(() => {
  jira.visible = new Set();
  jira.searches = [];
  jira.failSearch = false;
  jira.reads = [];
  jira.userRead = 'refused';
});

describe('the rows a viewer is shown', () => {
  it('leaves out a follow-up the viewer may not open, and asks Jira as the viewer', async () => {
    jira.visible = new Set(['11']);
    const seen = await visibleToViewer([followUp('11'), followUp('12')], []);
    expect(seen.followUps.map((each) => each.item.id)).toEqual(['11']);
    expect(jira.searches.every((search) => search.startsWith('user:'))).toBe(true);
  });

  it('shows waiting work only when both the work and its follow-up may be opened', async () => {
    jira.visible = new Set(['11', '21']);
    const seen = await visibleToViewer(
      [],
      [waiting('21', '11'), waiting('22', '11'), waiting('21', '12')],
    );
    expect(seen.waiting).toEqual([waiting('21', '11')]);
  });

  it('shows nothing when Jira cannot be asked', async () => {
    jira.visible = new Set(['11']);
    jira.failSearch = true;
    const seen = await visibleToViewer([followUp('11')], [waiting('11', '11')]);
    expect(seen).toEqual({ followUps: [], waiting: [] });
  });
});

describe("an agent's work item", () => {
  it('is not read by the app when Jira refused the person', async () => {
    jira.userRead = 'refused';
    await expect(nameWorkItem('SEC-88', settings, ['user', 'app'])).rejects.toBeInstanceOf(
      UserError,
    );
    expect(jira.reads).toEqual(['user: SEC-88']);
  });

  it('fails closed when Jira fails for the person, and is not retried as the app', async () => {
    jira.userRead = 'down';
    await expect(nameWorkItem('SEC-88', settings, ['user', 'app'])).rejects.toThrow(/503/);
    expect(jira.reads).toEqual(['user: SEC-88']);
  });

  it('is read by the app only where no person can be asked', async () => {
    jira.userRead = 'unusable';
    const named = await nameWorkItem('FERN-29', settings, ['user', 'app']);
    expect(named.item.id).toBe('900');
    expect(jira.reads).toEqual(['user: FERN-29', 'app: FERN-29']);
  });
});

describe('the deployment search', () => {
  it('asks about every follow-up, in batches short enough for JQL', async () => {
    const ids = Array.from({ length: 120 }, (_, index) => String(1000 + index));
    jira.visible = new Set(['1000', '1119']);
    await findDeployed(ids);
    const candidates = jira.searches.filter((jql) => jql.includes('~ "production" AND'));
    expect(candidates).toHaveLength(3);
    // Only the two candidates are asked again, to confirm them one record set at a time.
    const confirming = jira.searches.filter((jql) => !candidates.includes(jql));
    expect(confirming.every((jql) => jql.includes('issue in (1000, 1119)'))).toBe(true);
  });
});
