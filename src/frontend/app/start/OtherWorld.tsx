/** The other sample world, folded: offered only while no sample world is loaded. */
import React from 'react';
import { Inline, LoadingButton, Stack, Text } from '@forge/react';
import { SAMPLE_WORLD_WORDS } from '../../../shared/sampleWorldWords';
import type { DemoStatus, SampleWorldId } from '../../../shared/views/start';
import { Fold } from '../../components/Fold';
import { isBusy } from './DemoStatusLine';

interface Props {
  status: DemoStatus;
  busy: boolean;
  canManage: boolean;
  onLoad: (world: SampleWorldId) => void;
}

export const OtherWorld = ({ status, busy, canManage, onLoad }: Props) => {
  if (status.state !== 'absent' || !canManage) return null;
  const words = SAMPLE_WORLD_WORDS.fernhill;
  return (
    <Fold title="Or an invented company: Fernhill Tickets" summary={words.short}>
      <Stack space="space.150">
        <Text size="small" color="color.text.subtle">
          {words.about}
        </Text>
        <Inline>
          <LoadingButton
            isLoading={busy}
            isDisabled={isBusy(status)}
            onClick={() => onLoad('fernhill')}
          >
            {words.load}
          </LoadingButton>
        </Inline>
      </Stack>
    </Fold>
  );
};
