import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/api', () => ({ route: (s: TemplateStringsArray) => s.join('') }));
vi.mock('../../src/backend/jira/client', () => ({ jiraPost: vi.fn(), jiraGet: vi.fn() }));

const { isServiceChangeRecord, readChangeRecords } =
  await import('../../src/backend/jira/changeRecords');
const { jiraGet, jiraPost } = await import('../../src/backend/jira/client');

const issue = (workType: string, projectType: string) => ({
  fields: { issuetype: { name: workType }, project: { projectTypeKey: projectType } },
});

describe('only a real change record can count as a deployment', () => {
  it.each([
    ['[System] Change', 'service_desk', true],
    ['Change', 'service_desk', true],
    ['[System] Change', 'software', false],
    ['Task', 'service_desk', false],
    ['Story', 'software', false],
    ['Changelog entry', 'service_desk', false],
    ['[System] Change', '', false],
  ])('%s in a %s project: %s', (workType, projectType, expected) => {
    expect(isServiceChangeRecord(issue(workType, projectType))).toBe(expected);
  });

  it('a work item with no fields does not count', () => {
    expect(isServiceChangeRecord({})).toBe(false);
  });
});

describe('a change record is read with its outcome and its maker', () => {
  const change = (fields: Record<string, unknown>) => ({
    id: '9001',
    key: 'ITO-9',
    fields: {
      summary: 'Deployment 14 for "Billing: branches:master" to Production',
      issuetype: { name: '[System] Change' },
      project: { projectTypeKey: 'service_desk' },
      status: { name: 'Declined', statusCategory: { key: 'done' } },
      resolution: { name: 'Declined' },
      resolutiondate: '2026-12-10T10:00:00.000+0000',
      ...fields,
    },
  });

  const read = async (fields: Record<string, unknown>) => {
    const followUp = {
      id: '100',
      key: 'OPS-1',
      fields: {
        issuelinks: [{ type: { name: 'Deployments' }, outwardIssue: { id: '9001' } }],
      },
    };
    vi.mocked(jiraPost)
      .mockResolvedValueOnce({ issues: [followUp] })
      .mockResolvedValueOnce({ issues: [change(fields)] });
    return (await readChangeRecords(['100'], 'app')).get('100')?.[0];
  };

  it('asks Jira for the creator, and keeps the resolution and status names', async () => {
    const fact = await read({ creator: { accountType: 'app' } });
    expect(fact).toMatchObject({ resolution: 'Declined', status: 'Declined', madeBy: 'app' });
    const asked = vi.mocked(jiraPost).mock.calls.at(-1)?.[2] as { fields: string[] };
    expect(asked.fields).toContain('creator');
  });

  it.each([
    [{ accountType: 'atlassian' }, 'person'],
    [{ accountType: 'customer' }, 'person'],
    [{ accountType: 'unknown' }, undefined],
    [undefined, undefined],
  ])('a creator %j is made by %s', async (creator, madeBy) => {
    expect((await read({ creator }))?.madeBy).toBe(madeBy);
  });
});

describe('an app-made change to production is read with its history', () => {
  const production = (creator = 'app') => ({
    id: '9001',
    key: 'ITO-9',
    fields: {
      summary: 'Deployment 14 for "acme/billing: branches:master" to Production',
      issuetype: { name: '[System] Change' },
      project: { projectTypeKey: 'service_desk' },
      status: { name: 'Completed', statusCategory: { key: 'done' } },
      resolution: { name: 'Done' },
      creator: { accountType: creator },
    },
  });

  const read = async (history: unknown, creator = 'app') => {
    const followUp = {
      id: '100',
      fields: { issuelinks: [{ type: { name: 'Deployments' }, inwardIssue: { id: '9001' } }] },
    };
    vi.mocked(jiraPost)
      .mockReset()
      .mockResolvedValueOnce({ issues: [followUp] })
      .mockResolvedValueOnce({ issues: [production(creator)] });
    vi.mocked(jiraGet).mockReset();
    if (history instanceof Error) vi.mocked(jiraGet).mockRejectedValue(history);
    else vi.mocked(jiraGet).mockResolvedValue(history);
    return (await readChangeRecords(['100'], 'app')).get('100')?.[0];
  };

  const entry = (accountType: string, field: string, fieldId?: string) => ({
    author: { accountType },
    items: [{ field, ...(fieldId ? { fieldId } : {}) }],
  });

  it('no edits since it was made: not edited by a person', async () => {
    const fact = await read({ values: [], isLast: true });
    expect(fact?.editedByPerson).toBe(false);
  });

  it.each([
    ['summary', 'summary'],
    ['description', 'description'],
    ['Link', undefined],
  ])('a person changing its %s: edited by a person', async (field, fieldId) => {
    const fact = await read({ values: [entry('atlassian', field, fieldId)], isLast: true });
    expect(fact?.editedByPerson).toBe(true);
  });

  it('an app editing its summary, or a person moving its status: not edited by a person', async () => {
    const values = [entry('app', 'summary', 'summary'), entry('atlassian', 'status', 'status')];
    expect((await read({ values, isLast: true }))?.editedByPerson).toBe(false);
  });

  it('a history that cannot be read fails closed: unknown', async () => {
    const fact = await read(new Error('Jira GET failed with 403'));
    expect(fact).toBeDefined();
    expect(fact?.editedByPerson).toBeUndefined();
  });

  it('a history too long to read whole is unknown', async () => {
    const fact = await read({ values: [], isLast: false, total: 100_000 });
    expect(fact?.editedByPerson).toBeUndefined();
  });

  it('a change a person made is not asked about: its maker already decides', async () => {
    await read({ values: [], isLast: true }, 'atlassian');
    expect(jiraGet).not.toHaveBeenCalled();
  });
});
