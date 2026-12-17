/** The first week on a real site, as five steps that tick themselves from the records. */
import { describe, expect, it } from 'vitest';
import type { FirstWeekFacts } from '../../src/shared/firstWeek';
import { firstWeekSteps, showFirstWeek } from '../../src/shared/firstWeek';

const fresh: FirstWeekFacts = {
  scan: { status: 'done', incidentsFound: 12 },
  proposalsWaiting: 0,
  filesApproved: 0,
  paired: false,
  backfillRan: false,
  agentUsed: false,
};

const titles = (facts: FirstWeekFacts) =>
  firstWeekSteps(facts).map((step) => `${step.done ? '✓' : '·'} ${step.title}`);

describe('the first week, step by step', () => {
  it('starts with the scan done and everything else to do, in order', () => {
    expect(titles(fresh)).toEqual([
      '✓ Scan your incidents (done: 12 found)',
      '· Pair GitHub or Bitbucket',
      '· Run backfill once',
      '· Approve each fix’s files (none proposed yet)',
      '· Turn on coding-agent tools',
    ]);
  });

  it('counts what waits, and is done once nothing waits and files were approved', () => {
    expect(titles({ ...fresh, proposalsWaiting: 7 })[3]).toBe(
      '· Approve each fix’s files (7 waiting)',
    );
    expect(titles({ ...fresh, proposalsWaiting: 2, filesApproved: 5 })[3]).toBe(
      '· Approve each fix’s files (2 waiting)',
    );
    expect(titles({ ...fresh, filesApproved: 5 })[3]).toBe(
      '✓ Approve each fix’s files (done: 5 approved)',
    );
  });

  it('ticks pairing, backfill and agents from what the records show', () => {
    expect(titles({ ...fresh, paired: true, backfillRan: true, agentUsed: true })).toEqual([
      '✓ Scan your incidents (done: 12 found)',
      '✓ Pair GitHub or Bitbucket (done)',
      '✓ Run backfill once (done)',
      '· Approve each fix’s files (none proposed yet)',
      '✓ Turn on coding-agent tools (done: an agent has checked a change)',
    ]);
  });

  it('says a scan under way, or not yet run, without a count', () => {
    expect(titles({ ...fresh, scan: { status: 'running', incidentsFound: 0 } })[0]).toBe(
      '· Scan your incidents (reading now)',
    );
    expect(titles({ ...fresh, scan: { status: 'failed', incidentsFound: 0 } })[0]).toBe(
      '· Scan your incidents (it could not be read: read again)',
    );
  });

  it('gives every step one action', () => {
    expect(firstWeekSteps(fresh).map((step) => step.action)).toEqual([
      'scan',
      'pairing',
      'pairing',
      'proposals',
      'agents',
    ]);
  });

  it('is shown on a real site until every step is done', () => {
    expect(showFirstWeek(fresh)).toBe(true);
    expect(showFirstWeek({ ...fresh, scan: { status: 'done', incidentsFound: 0 } })).toBe(false);
    const all = {
      ...fresh,
      filesApproved: 3,
      paired: true,
      backfillRan: true,
      agentUsed: true,
    };
    expect(showFirstWeek(all)).toBe(false);
  });
});
