/**
 * The life of a sore spot in one line: proposed, open, healed, and whether the cure held.
 * Accepted and retired are decisions shown in words beside it, not stages.
 */
import React from 'react';
import { ProgressTracker } from '@forge/react';
import type { SoreSpotState } from '../../shared/domain';

type Status = 'unvisited' | 'visited' | 'current' | 'disabled';

const STAGES = ['proposed', 'open', 'healed', 'held'] as const;
type Stage = (typeof STAGES)[number];

const LABEL: Record<Stage, string> = {
  proposed: 'To review: proposed from the records',
  open: 'Open: changes are warned',
  healed: 'Healed: the follow-up shipped',
  held: 'Held: not hurt again',
};

/** Where this sore spot is. Accepted counts as open; retired as healed, without a verdict. */
function reached(state: SoreSpotState, held?: boolean): number {
  if (state === 'proposed') return 0;
  if (state === 'open' || state === 'accepted') return 1;
  return held ? 3 : 2;
}

export interface LifecycleProps {
  state: SoreSpotState;
  /** True once it has held long enough to say; false when re-injured; absent otherwise. */
  held?: boolean;
}

export const Lifecycle = ({ state, held }: LifecycleProps) => {
  const at = reached(state, held);
  const statusOf = (index: number, stage: Stage): Status => {
    if (stage === 'held' && held === false) return 'disabled';
    if (index < at) return 'visited';
    return index === at ? 'current' : 'unvisited';
  };
  return (
    <ProgressTracker
      label="The life of this sore spot"
      items={STAGES.map((stage, index) => ({
        id: stage,
        label: stage === 'held' && held === false ? 'Did not hold: hurt again' : LABEL[stage],
        percentageComplete: index < at ? 100 : 0,
        status: statusOf(index, stage),
      }))}
    />
  );
};
