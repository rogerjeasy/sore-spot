/** Start here says what a remove takes away, and where a project can come from. */
import { describe, expect, it } from 'vitest';
import { noProjectLine, removeOwnWhat, removeSampleWhat } from '../../src/shared/startWords';

describe('the words before a remove', () => {
  it('names the sample project and says it goes to Jira’s trash', () => {
    const line = removeSampleWhat('FERN');
    expect(line).toContain('Jira project FERN');
    expect(line).toContain('Jira’s trash');
  });

  it('names the three work items and says they are deleted for good', () => {
    const line = removeOwnWhat(['OPS-1', 'OPS-2', 'OPS-3']);
    expect(line.startsWith('OPS-1, OPS-2, OPS-3')).toBe(true);
    expect(line).toContain('cannot be undone');
    expect(removeOwnWhat([])).toContain('The three work items it made');
  });
});

describe('an empty project list', () => {
  it('points to the sample world when it can be loaded', () => {
    expect(noProjectLine({ loading: false, canLoad: true })).toContain('Load the sample world');
  });

  it('says the sample project is coming while it loads', () => {
    expect(noProjectLine({ loading: true, canLoad: false })).toContain('appears here');
  });

  it('points to Jira when the sample world cannot help', () => {
    const line = noProjectLine({ loading: false, canLoad: false });
    expect(line).toContain('Create a project in Jira');
    expect(line).not.toContain('sample');
  });
});
