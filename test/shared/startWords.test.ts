/** Start here says what a remove takes away, and where a project can come from. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  chartLabel,
  fullTitlesLine,
  MORE,
  noProjectLine,
  RECURRING_CHART,
  removeOwnWhat,
  removeSampleWhat,
  reviewNewSoreSpots,
  ROVO,
  scanLead,
  scanLine,
} from '../../src/shared/startWords';
import type { ScanView } from '../../src/shared/views/start';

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

const scan = (change: Partial<ScanView>): ScanView => ({
  status: 'done',
  incidentsFound: 0,
  withUnfinished: 0,
  capped: false,
  ...change,
});

describe('what leads Start here', () => {
  it('leads with the sample world while the site is read, or when it holds nothing', () => {
    expect(scanLead(scan({ status: 'never' }))).toBe('reading');
    expect(scanLead(scan({ status: 'failed' }))).toBe('failed');
    expect(scanLead(scan({}))).toBe('nothing');
  });

  it('leads with what was found once the site holds incidents, or ones that keep coming back', () => {
    expect(scanLead(scan({ incidentsFound: 2 }))).toBe('found');
    expect(scanLead(scan({}), true)).toBe('found');
    // Read again: it keeps leading with what it found, so the page does not jump.
    expect(scanLead(scan({ status: 'running', incidentsFound: 4 }))).toBe('found');
  });
});

describe('the scan in words, never a row of zeros', () => {
  it('says an empty site plainly and points to the sample world', () => {
    const line = scanLine(scan({}));
    expect(line).toContain('no resolved incident has linked work yet');
    expect(line).toContain('sample world');
    expect(line).not.toMatch(/\b0\b|–/);
  });

  it('says what was found, and that nothing is sore when every piece of work is finished', () => {
    expect(scanLine(scan({ incidentsFound: 5 }))).toBe(
      'Found 5 resolved incidents with linked work. All of that work is finished, so nothing is sore.',
    );
  });

  it('counts the unfinished and the oldest, singular and plural right', () => {
    expect(scanLine(scan({ incidentsFound: 1, withUnfinished: 1, oldestDays: 40 }))).toBe(
      'Found 1 resolved incident with linked work. 1 of them has an unfinished follow-up, the oldest open 40 days.',
    );
    expect(scanLine(scan({ incidentsFound: 7, withUnfinished: 3 }))).toBe(
      'Found 7 resolved incidents with linked work. 3 of them have an unfinished follow-up.',
    );
  });

  it('says a failed read and what to do', () => {
    expect(scanLine(scan({ status: 'failed' }))).toContain('could not be read');
  });
});

describe('the way in without Rovo', () => {
  it('counts the MCP server’s tools as manifest.yml declares them', () => {
    const manifest = readFileSync(new URL('../../manifest.yml', import.meta.url), 'utf8');
    const mcp = manifest.split('rovo:mcp:')[1]?.split('rovo:skill:')[0] ?? '';
    const tools = mcp.split('tools:')[1]?.match(/^\s+- [a-z-]+$/gm) ?? [];
    const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    expect(tools.length).toBeGreaterThan(0);
    expect(ROVO.without).toContain(`the same ${words[tools.length]} tools`);
  });
});

describe('“More” at the foot of Start here', () => {
  it('names only what it holds, in the order shown', () => {
    expect(MORE.summary({ agent: false, fernhill: false, switchedOff: false })).toBe(
      'How it works and the words it uses.',
    );
    expect(MORE.summary({ agent: true, fernhill: false, switchedOff: true })).toBe(
      'How it works and the words it uses, asking an agent and what is off on this site.',
    );
    expect(MORE.switchedOff(1)).toBe('1 thing off on this site');
  });
});

describe('the chart of incidents that came back', () => {
  it('keeps its legend to two words, so the chart does not cut it', () => {
    expect(RECURRING_CHART.series).toBe('Came back');
  });

  it('shortens a long title at a word, within what the axis shows', () => {
    const long = 'Billing system is sending duplicate bills to customers';
    expect(chartLabel(long)).toBe('Billing system is sending…');
    expect(chartLabel(long).length).toBeLessThanOrEqual(RECURRING_CHART.labelMax);
    expect(chartLabel('Checkout down')).toBe('Checkout down');
  });

  it('says every title in full under the chart when any was shortened', () => {
    const long = 'Billing system is sending duplicate bills to customers';
    expect(fullTitlesLine([long, 'Checkout down'])).toBe(
      'The bars in full, top to bottom: “Billing system is sending duplicate bills to customers”; “Checkout down”.',
    );
    expect(fullTitlesLine(['Checkout down'])).toBe('');
  });
});

describe('the button that opens the new sore spots', () => {
  it('names sore spots to review, never "proposed", so it cannot be read as files to approve', () => {
    expect(reviewNewSoreSpots(4)).toBe('Review 4 new sore spots');
    expect(reviewNewSoreSpots(1)).toBe('Review 1 new sore spot');
    expect(reviewNewSoreSpots(4)).not.toMatch(/propos/i);
  });
});
