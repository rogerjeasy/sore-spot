/** "You walked the whole loop" is said only when every recorded step is done. */
import { describe, expect, it } from 'vitest';
import { loopLeftLine, loopState } from '../../src/shared/loop';

// The sample world's path: opening the board leaves no record; answering and healing do.
const sample = (answered: boolean, healed: boolean) => [
  { key: 'board' },
  { key: 'check', done: answered },
  { key: 'deploy', done: healed },
];

const AGAIN = 'Remove the sample world and load it again.';

describe('the loop is closed only by every recorded step', () => {
  it('is closed when the change was answered and the follow-up healed', () => {
    expect(loopState(sample(true, true))).toEqual({ kind: 'closed' });
  });

  it('is not closed by healing alone: the unanswered step is named as skipped', () => {
    const state = loopState(sample(false, true));
    expect(state).toEqual({ kind: 'skipped', left: [2] });
    const line = loopLeftLine(state, AGAIN);
    expect(line).toBe(`Step 2 was skipped, so the loop is not closed. ${AGAIN}`);
  });

  it('names the step still ahead when the walk is under way, in order', () => {
    const state = loopState(sample(true, false));
    expect(state).toEqual({ kind: 'under_way', left: [3] });
    expect(loopLeftLine(state, AGAIN)).toBe('Step 3 left to do.');
  });

  it('says nothing extra before any step is recorded', () => {
    const state = loopState(sample(false, false));
    expect(state).toEqual({ kind: 'not_started' });
    expect(loopLeftLine(state, AGAIN)).toBeUndefined();
  });

  it('is never closed by steps that leave no record', () => {
    expect(loopState([{ key: 'board' }])).toEqual({ kind: 'not_started' });
  });

  it('lists several steps left in plain English', () => {
    const own = [
      { key: 'review', done: false },
      { key: 'check', done: false },
      { key: 'deploy', done: true },
    ];
    expect(loopLeftLine(loopState(own), AGAIN)).toBe(
      `Steps 1 and 2 were skipped, so the loop is not closed. ${AGAIN}`,
    );
    const ahead = [
      { key: 'review', done: true },
      { key: 'check', done: false },
      { key: 'deploy', done: false },
    ];
    expect(loopLeftLine(loopState(ahead), AGAIN)).toBe('Steps 2 and 3 left to do.');
  });
});
