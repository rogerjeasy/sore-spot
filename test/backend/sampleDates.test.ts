import { afterEach, describe, expect, it } from 'vitest';
import { createStoryClock } from '../../src/backend/sample/dates';
import { formatDate, sayReplayDates, showDatesIn } from '../../src/shared/format';
import type { ReplayClock } from '../../src/shared/replay';
import { realBoard, realDate, realReceipt, realReview } from '../../src/shared/replay';
import type { BoardView } from '../../src/shared/views/board';
import type { HealingReceipt } from '../../src/shared/views/receipt';
import type { ReviewView } from '../../src/shared/views/review';

// The Wikimedia world, replayed as of 12 February 2020 and loaded on 17 December 2026.
const loaded = new Date('2026-12-17T09:30:00.000Z');
const story = createStoryClock('2020-02-12', loaded);
const clock: ReplayClock = story.replay;
const live = '2026-12-17T10:15:00.000Z';

const receipt = (healedAt: string): HealingReceipt => ({
  occurredAt: story.at('2019-02-11'),
  healedAt,
  tookDays: 367,
  targetWeeks: 8,
  withinTarget: false,
  runInto: 9,
  plansChanged: 1,
  workReleased: 0,
});

afterEach(() => {
  sayReplayDates(undefined);
  showDatesIn('UTC');
});

describe('sample dates: the day it was, or the day it happened live, never a moved one', () => {
  it('the story clock says how far it moved the story, and when', () => {
    expect(clock.loadedAt).toBe(loaded.toISOString());
    expect(formatDate(story.at('2019-02-11'))).not.toBe('11 February 2019');
    expect(formatDate(realDate(story.at('2019-02-11'), clock))).toBe('11 February 2019');
  });

  it('keeps a live event, after the load, as it happened', () => {
    expect(realDate(live, clock)).toBe(live);
    expect(realDate('2026-12-20T08:00:00.000Z', undefined)).toBe('2026-12-20T08:00:00.000Z');
  });

  it('the server says a moved date as the day it was while it reads sample records', () => {
    sayReplayDates(clock);
    expect(formatDate(story.at('2019-12-15'))).toBe('15 December 2019');
    expect(formatDate(live)).toBe('17 December 2026');
    sayReplayDates(undefined);
    expect(formatDate(live)).toBe('17 December 2026');
  });

  it('a replayed incident that healed live says the days only: its dates are on two clocks', () => {
    const mixed = realReceipt(receipt(live), clock);
    expect(mixed.daysOnly).toBe(true);
    expect(formatDate(mixed.occurredAt)).toBe('11 February 2019');
    expect(formatDate(mixed.healedAt)).toBe('17 December 2026');
  });

  it('a receipt healed inside the story keeps both real dates and its days', () => {
    const healed = realReceipt(receipt(story.at('2020-02-13')), clock);
    expect(healed.daysOnly).toBeUndefined();
    expect(formatDate(healed.healedAt)).toBe('13 February 2020');
  });

  it('leaves the site’s own records alone', () => {
    const own = receipt(live);
    expect(realReceipt(own, undefined)).toBe(own);
  });

  it('the review page shows the proposal on its real day and the live deployment on today', () => {
    const view = {
      incident: { id: '1', key: 'WMR-1', title: 'x', occurredAt: story.at('2019-02-11') },
      history: [
        { at: story.at('2019-12-15'), state: 'proposed', title: 'Proposed', lines: [] },
        { at: live, title: 'Production deployment recorded', lines: [] },
      ],
      places: [],
      renames: [],
      words: { whatHappened: '', watchFor: '', approved: false, version: 0 },
      drafting: { on: false, used: 0, cap: 0, pending: false },
      receipt: receipt(live),
    } as unknown as ReviewView;
    const real = realReview(view, clock);
    expect(real.history.map((entry) => formatDate(entry.at))).toEqual([
      '15 December 2019',
      '17 December 2026',
    ]);
    expect(formatDate(real.incident.occurredAt)).toBe('11 February 2019');
    expect(real.receipt?.daysOnly).toBe(true);
  });

  it('moves every week of the board’s debt chart back together: it is counted on the story’s clock', () => {
    const board = {
      waiting: [],
      toReview: [],
      open: [],
      history: [],
      repeats: [],
      attention: { noisy: [], staleFiles: [], pending: [], pendingHidden: 0 },
      debt: [{ weekEnd: '2026-12-20T00:00:00.000Z', open: 3, healed: 1 }],
    } as unknown as BoardView;
    expect(formatDate(realBoard(board, clock).debt[0]?.weekEnd ?? '')).toBe('16 February 2020');
  });
});
