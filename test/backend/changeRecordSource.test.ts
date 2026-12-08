import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/api', () => ({ route: (s: TemplateStringsArray) => s.join('') }));
vi.mock('../../src/backend/jira/client', () => ({ jiraPost: vi.fn() }));

const { isServiceChangeRecord } = await import('../../src/backend/jira/changeRecords');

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
