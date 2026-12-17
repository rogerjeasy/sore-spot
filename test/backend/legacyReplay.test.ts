/** A sample world loaded before its clock was stored: the shift is worked out from its rows. */
import { describe, expect, it } from 'vitest';
import { createStoryClock } from '../../src/backend/sample/dates';
import { WIKIMEDIA } from '../../src/backend/sample/data/wikimedia';
import { inferReplayClock } from '../../src/backend/sample/legacyReplay';
import { formatDate } from '../../src/shared/format';
import { realDate } from '../../src/shared/replay';

const storyDays = WIKIMEDIA.soreSpots.map((soreSpot) => soreSpot.occurredOn);
const earliest = [...storyDays].sort()[0] as string;

/** What a load at `startedAt`, written ready at `readyAt`, left stored. */
function loadedAt(startedAt: string, readyAt: string) {
  const clock = createStoryClock(WIKIMEDIA.storyToday, new Date(startedAt));
  return {
    clock,
    stored: {
      storyToday: WIKIMEDIA.storyToday,
      storyDays,
      storedDates: storyDays.map((day) => clock.at(day)),
      loadedAt: readyAt,
    },
  };
}

describe('a sample world with no stored replay clock', () => {
  it('finds the loader’s shift from its stored incidents, and shows each on its real day', () => {
    const { clock, stored } = loadedAt('2026-12-10T08:00:00.000Z', '2026-12-10T08:02:00.000Z');
    const inferred = inferReplayClock(stored);
    expect(inferred?.shiftDays).toBe(clock.replay.shiftDays);
    const [year, month, day] = earliest.split('-');
    expect(formatDate(realDate(clock.at(earliest), inferred))).toBe(
      formatDate(`${year}-${month}-${day}T12:00:00.000Z`),
    );
  });

  it('keeps a live event after the load as it happened', () => {
    const { stored } = loadedAt('2026-12-10T08:00:00.000Z', '2026-12-10T08:02:00.000Z');
    const live = '2026-12-17T10:00:00.000Z';
    expect(realDate(live, inferReplayClock(stored))).toBe(live);
  });

  it('is right to the day when the load crossed noon, where the load time alone is a day out', () => {
    const { clock, stored } = loadedAt('2026-12-10T11:59:00.000Z', '2026-12-10T12:01:00.000Z');
    expect(inferReplayClock(stored)?.shiftDays).toBe(clock.replay.shiftDays);
    expect(inferReplayClock({ ...stored, storedDates: [] })?.shiftDays).toBe(
      clock.replay.shiftDays + 1,
    );
  });

  it('does not trust stored incidents that disagree with the load time', () => {
    const { clock, stored } = loadedAt('2026-12-10T08:00:00.000Z', '2026-12-10T08:02:00.000Z');
    const odd = { ...stored, storedDates: ['2026-01-01T12:00:00.000Z'] };
    expect(inferReplayClock(odd)?.shiftDays).toBe(clock.replay.shiftDays);
  });

  it('infers nothing without a load time', () => {
    const { stored } = loadedAt('2026-12-10T08:00:00.000Z', '2026-12-10T08:02:00.000Z');
    expect(inferReplayClock({ ...stored, loadedAt: undefined })).toBeUndefined();
  });
});
