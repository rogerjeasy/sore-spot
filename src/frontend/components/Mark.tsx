import React from 'react';
import { Lozenge, Tooltip } from '@forge/react';
import type { LozengeProps } from '@forge/react';
import type { SoreSpotState } from '../../shared/domain';
import { STATE_MARK, STATE_TIP, STATE_WORD } from '../../shared/words';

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

/**
 * One mark for every state. The shape and the word carry the state; colour only helps. A calm
 * mark is grey: it is said beside news that matters more, such as a follow-up that shipped.
 */
export const Mark = ({ state, calm = false }: { state: SoreSpotState; calm?: boolean }) => (
  // The tooltip says what the state means: the product's words, defined where they appear.
  <Tooltip content={STATE_TIP[state]}>
    <Lozenge
      appearance={calm ? 'default' : STATE_APPEARANCE[state]}
      isBold={!calm && state === 'open'}
    >
      {`${STATE_MARK[state]} ${STATE_WORD[state]}`}
    </Lozenge>
  </Tooltip>
);
