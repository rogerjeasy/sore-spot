/** What changed since Sore Spot was installed, counted from its own records and nothing else. */
import { describe, expect, it } from 'vitest';
import { sinceInstall } from '../../src/core/sinceInstall';
import { sinceInstallLines } from '../../src/shared/sinceInstallWords';

const INSTALLED = '2026-06-01T00:00:00.000Z';

describe('since install', () => {
  it('counts follow-ups shipped since install, and the median days from incident to production', () => {
    const result = sinceInstall({
      installedAt: INSTALLED,
      shipped: [
        // Shipped before the install: not counted.
        {
          followUpId: 'f0',
          incidentAt: '2026-01-01T00:00:00Z',
          deployedAt: '2026-05-01T00:00:00Z',
        },
        {
          followUpId: 'f1',
          incidentAt: '2026-06-01T00:00:00Z',
          deployedAt: '2026-06-11T00:00:00Z',
        },
        {
          followUpId: 'f2',
          incidentAt: '2026-06-01T00:00:00Z',
          deployedAt: '2026-07-01T00:00:00Z',
        },
        {
          followUpId: 'f3',
          incidentAt: '2026-05-01T00:00:00Z',
          deployedAt: '2026-08-09T00:00:00Z',
        },
      ],
      healedAt: ['2026-05-30T00:00:00Z', '2026-07-01T00:00:00Z'],
      released: [
        { workItemId: 'w1', followUpId: 'f1', ref: 'a', at: '2026-06-11T00:00:00Z' },
        { workItemId: 'w1', followUpId: 'f1', ref: 'b', at: '2026-06-12T00:00:00Z' },
        { workItemId: 'w2', followUpId: 'f2', ref: 'ended:done:w2', at: '2026-07-02T00:00:00Z' },
        { workItemId: 'w3', followUpId: 'f9', ref: 'c', at: '2026-07-02T00:00:00Z' },
      ],
    });
    expect(result).toEqual({
      since: INSTALLED,
      shipped: 3,
      // 10, 30 and 100 days: the middle one.
      medianDays: 30,
      healed: 1,
      // w1 once; w2's wait ended with the work item; f9 never shipped.
      toldToGoAhead: 1,
    });
  });

  it('takes the mean of the two middle values for an even count', () => {
    const result = sinceInstall({
      installedAt: INSTALLED,
      shipped: [
        {
          followUpId: 'f1',
          incidentAt: '2026-06-01T00:00:00Z',
          deployedAt: '2026-06-11T00:00:00Z',
        },
        {
          followUpId: 'f2',
          incidentAt: '2026-06-01T00:00:00Z',
          deployedAt: '2026-06-21T00:00:00Z',
        },
      ],
      healedAt: [],
      released: [],
    });
    expect(result.medianDays).toBe(15);
  });

  it('gives no median when nothing shipped, and says so plainly', () => {
    const result = sinceInstall({
      installedAt: INSTALLED,
      shipped: [],
      healedAt: [],
      released: [],
    });
    expect(result).toEqual({ since: INSTALLED, shipped: 0, healed: 0, toldToGoAhead: 0 });
    expect(sinceInstallLines(result)).toEqual({
      title: 'Since install, 1 June 2026',
      tiles: [],
      none: 'No follow-up has shipped since Sore Spot was installed on 1 June 2026.',
    });
  });

  it('says each count in words, leaving out a zero', () => {
    expect(
      sinceInstallLines({
        since: INSTALLED,
        shipped: 3,
        medianDays: 30,
        healed: 1,
        toldToGoAhead: 0,
      }),
    ).toEqual({
      title: 'Since install, 1 June 2026',
      tiles: [
        { value: '3', label: 'follow-ups shipped' },
        { value: '30 days', label: 'median from incident to production' },
        { value: '1', label: 'sore spot healed' },
      ],
      none: undefined,
    });
  });
});
