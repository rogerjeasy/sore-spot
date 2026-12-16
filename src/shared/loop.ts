/**
 * How far a path through "Start here" has been walked, read from its steps. A loop is closed
 * only when every step that leaves a record is done: healing alone does not close it.
 */

export interface StepMark {
  key: string;
  /** Undefined for a step that leaves no record, such as opening a page. */
  done?: boolean;
}

export type LoopState =
  /** Nothing recorded yet: the steps speak for themselves. */
  | { kind: 'not_started' }
  /** Some steps done, the rest still ahead, in order. */
  | { kind: 'under_way'; left: number[] }
  /** A later step is done while an earlier one is not: that one was skipped. */
  | { kind: 'skipped'; left: number[] }
  | { kind: 'closed' };

/** Step numbers count from 1, as on the screen, and include steps that leave no record. */
export function loopState(steps: readonly StepMark[]): LoopState {
  const recorded = steps
    .map((step, index) => ({ number: index + 1, done: step.done }))
    .filter((step) => step.done !== undefined);
  const left = recorded.filter((step) => !step.done).map((step) => step.number);
  if (recorded.length === 0 || left.length === recorded.length) return { kind: 'not_started' };
  if (left.length === 0) return { kind: 'closed' };
  const lastDone = Math.max(...recorded.filter((step) => step.done).map((step) => step.number));
  return left.some((number) => number < lastDone)
    ? { kind: 'skipped', left }
    : { kind: 'under_way', left };
}

const stepNames = (numbers: readonly number[]): string => {
  const names = numbers.map(String);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return `${names.length > 1 ? 'Steps' : 'Step'} ${list}`;
};

/**
 * The line under the steps when the loop is not closed: which step is left. A skipped step
 * may no longer be possible (its card goes quiet once the fix ships), so it says how to
 * walk the loop again from the start.
 */
export function loopLeftLine(state: LoopState, startAgain: string): string | undefined {
  if (state.kind === 'under_way') return `${stepNames(state.left)} left to do.`;
  if (state.kind === 'skipped')
    return `${stepNames(state.left)} ${state.left.length > 1 ? 'were' : 'was'} skipped, so the loop is not closed. ${startAgain}`;
  return undefined;
}
