import React from 'react';
import { Lozenge } from '@forge/react';
import type { LozengeProps } from '@forge/react';
import type { SoreSpotState } from '../../shared/domain';
import { STATE_MARK, STATE_WORD } from '../../shared/words';

const APPEARANCE: Record<SoreSpotState, LozengeProps['appearance']> = {
  proposed: 'default',
  open: 'moved',
  healed: 'success',
  accepted: 'inprogress',
  retired: 'removed',
};

/** One mark for every state. The shape and the word carry the state; colour only helps. */
export const Mark = ({ state }: { state: SoreSpotState }) => (
  <Lozenge appearance={APPEARANCE[state]} isBold={state === 'open'}>
    {`${STATE_MARK[state]} ${STATE_WORD[state]}`}
  </Lozenge>
);
