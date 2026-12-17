/**
 * The debt chart's words agree with the rest of the board: a sore spot found already closed
 * when Sore Spot was installed is said as such, never as healed, so the chart never reads
 * "1 healed" beside a Healed tab of 0. Its dates carry the year when the range needs one.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { debtDay, debtTrendLine, debtNeedsYear } from '../../src/shared/debtWords';
import { showDatesIn } from '../../src/shared/format';

const point = (weekEnd: string, open: number, healed = 0) => ({ weekEnd, open, healed });

const points = [
  point('2025-12-25T12:00:00.000Z', 5),
  point('2026-01-01T12:00:00.000Z', 4, 1),
  point('2026-12-10T12:00:00.000Z', 4),
];

beforeEach(() => showDatesIn('UTC'));

describe('the debt chart’s trend line', () => {
  it('says a sore spot closed before install as such, and nothing healed since', () => {
    expect(
      debtTrendLine(points, {
        closedBeforeInstall: 1,
        installedAt: '2026-12-06T09:00:00.000Z',
        now: new Date('2026-12-17T12:00:00.000Z'),
      }),
    ).toBe(
      '4 not yet healed now, down from 5 on 25 December 2025. 1 was closed before Sore Spot was installed on 6 December 2026; none has healed since.',
    );
  });

  it('counts healed since install apart from those closed before', () => {
    const more = [...points.slice(0, 2), point('2026-12-10T12:00:00.000Z', 2, 2)];
    expect(
      debtTrendLine(more, {
        closedBeforeInstall: 1,
        installedAt: '2026-12-06T09:00:00.000Z',
        now: new Date('2026-12-17T12:00:00.000Z'),
      }),
    ).toBe(
      '2 not yet healed now, down from 5 on 25 December 2025. 1 was closed before Sore Spot was installed on 6 December 2026, and 2 healed since.',
    );
  });

  it('says healed in between where nothing was closed before install', () => {
    expect(debtTrendLine(points, { now: new Date('2026-12-17T12:00:00.000Z') })).toBe(
      '4 not yet healed now, down from 5 on 25 December 2025. 1 healed in between.',
    );
  });
});

describe('the debt chart’s dates', () => {
  it('carry the year when the range crosses years', () => {
    const now = new Date('2026-12-17T12:00:00.000Z');
    expect(debtNeedsYear(points, now)).toBe(true);
    expect(debtDay(points[0]!.weekEnd, true)).toBe('25 Dec 2025');
  });

  it('carry the year when the range is not this year', () => {
    const old = [point('2019-03-01T12:00:00.000Z', 1), point('2019-06-01T12:00:00.000Z', 1)];
    expect(debtNeedsYear(old, new Date('2026-12-17T12:00:00.000Z'))).toBe(true);
  });

  it('leave it out within this year', () => {
    const now = [point('2026-03-01T12:00:00.000Z', 1), point('2026-06-01T12:00:00.000Z', 1)];
    expect(debtNeedsYear(now, new Date('2026-12-17T12:00:00.000Z'))).toBe(false);
    expect(debtDay(now[0]!.weekEnd, false)).toBe('1 March');
  });
});
