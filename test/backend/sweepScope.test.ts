/** The daily sweep looks again at healed sore spots, within bounds. */
import { describe, expect, it } from 'vitest';
import { healedToRecheck, MAX_HEALED_PER_SWEEP } from '../../src/backend/services/sweepScope';

const NOW = new Date('2026-12-08T00:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

const healed = (id: string, days: number) => ({ id, stateAt: daysAgo(days) });
const followUp = (soreSpotId: string, workItemId: string, createdDaysAgo = 400) => ({
  soreSpotId,
  workItemId,
  role: 'follow_up' as const,
  status: 'approved' as const,
  createdAt: daysAgo(createdDaysAgo),
});
const done = (id: string, doneDaysAgo: number) => ({
  id,
  statusCategory: 'done' as const,
  doneAt: daysAgo(doneDaysAgo),
});

describe('healedToRecheck', () => {
  it('takes every sore spot healed in the last 180 days', () => {
    expect(healedToRecheck([healed('a', 10), healed('b', 179)], [], [], NOW)).toEqual(['a', 'b']);
  });

  it('leaves an older healing alone while its follow-ups are as they were', () => {
    const ids = healedToRecheck(
      [healed('old', 300)],
      [followUp('old', 'w1')],
      [done('w1', 310)],
      NOW,
    );
    expect(ids).toEqual([]);
  });

  it('takes an older healing whose follow-up is no longer done', () => {
    const ids = healedToRecheck(
      [healed('old', 300)],
      [followUp('old', 'w1')],
      [{ id: 'w1', statusCategory: 'in_progress' as const }],
      NOW,
    );
    expect(ids).toEqual(['old']);
  });

  it('takes an older healing that gained a follow-up, or whose follow-up was done again later', () => {
    const added = healedToRecheck([healed('old', 300)], [followUp('old', 'w2', 20)], [], NOW);
    const redone = healedToRecheck(
      [healed('old', 300)],
      [followUp('old', 'w1')],
      [done('w1', 5)],
      NOW,
    );
    expect(added).toEqual(['old']);
    expect(redone).toEqual(['old']);
  });

  it('is bounded, newest healing first', () => {
    const many = Array.from({ length: MAX_HEALED_PER_SWEEP + 5 }, (_, index) =>
      healed(`s${index}`, index % 170),
    );
    const ids = healedToRecheck(many, [], [], NOW);
    expect(ids).toHaveLength(MAX_HEALED_PER_SWEEP);
    expect(ids[0]).toBe('s0');
  });
});
