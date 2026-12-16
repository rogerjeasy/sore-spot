import React from 'react';
import { Lozenge } from '@forge/react';
import type { LozengeProps } from '@forge/react';
import type { SoreSpotState } from '../../shared/domain';
import { STATE_MARK, STATE_WORD } from '../../shared/words';

/**
 * The same colours on every screen: open is red, waiting is yellow, healed is green, and a
 * proposal nobody has reviewed yet is grey. An accepted risk is blue: it speaks again later.
 */
export const STATE_APPEARANCE: Record<SoreSpotState, LozengeProps['appearance']> = {
  proposed: 'default',
  open: 'removed',
  healed: 'success',
  accepted: 'inprogress',
  retired: 'default',
};

/** One mark for every state. The shape and the word carry the state; colour only helps. */
export const Mark = ({ state }: { state: SoreSpotState }) => (
  <Lozenge appearance={STATE_APPEARANCE[state]} isBold={state === 'open'}>
    {`${STATE_MARK[state]} ${STATE_WORD[state]}`}
  </Lozenge>
);
