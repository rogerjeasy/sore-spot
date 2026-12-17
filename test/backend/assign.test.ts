/** "Assign" from the ranking assigns as the viewer, and says a refusal plainly. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JiraError } from '../../src/backend/jira/client';

const state = vi.hoisted(() => ({
  status: 0,
  assigned: [] as Array<[string, string]>,
}));

vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItem: async (id: string) => (id === '10' ? { id: '10', itemKey: 'WMR-6' } : undefined),
}));
vi.mock('../../src/backend/jira/accounts', () => ({
  assignAsViewer: async (issueId: string, accountId: string) => {
    if (state.status) throw new JiraError(state.status, 'PUT', 'refused');
    state.assigned.push([issueId, accountId]);
  },
}));

const { assignFollowUp } = await import('../../src/backend/services/assign');

describe('assigning a ranked follow-up', () => {
  beforeEach(() => {
    state.status = 0;
    state.assigned = [];
  });

  it('assigns it in Jira as the viewer, and names who has it', async () => {
    const said = await assignFollowUp({ followUpId: '10', accountId: 'tom', name: 'Tom Okafor' });
    expect(state.assigned).toEqual([['10', 'tom']]);
    expect(said).toBe('WMR-6 is assigned to Tom Okafor.');
  });

  it('says plainly when the viewer may not assign it', async () => {
    state.status = 403;
    await expect(assignFollowUp({ followUpId: '10', accountId: 'tom' })).rejects.toThrow(
      'Jira does not let you assign WMR-6.',
    );
  });

  it('says plainly when the person cannot be assigned work there', async () => {
    state.status = 400;
    await expect(assignFollowUp({ followUpId: '10', accountId: 'tom' })).rejects.toThrow(
      'cannot be assigned work in its project',
    );
  });

  it('asks for a person, and refuses a work item it does not know', async () => {
    await expect(assignFollowUp({ followUpId: '10', accountId: ' ' })).rejects.toThrow(
      'Choose a person',
    );
    await expect(assignFollowUp({ followUpId: '99', accountId: 'tom' })).rejects.toThrow(
      'not a follow-up Sore Spot knows',
    );
    expect(state.assigned).toEqual([]);
  });
});
