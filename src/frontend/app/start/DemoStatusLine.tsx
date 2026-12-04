import React from 'react';
import { Text } from '@forge/react';
import type { DemoStatus } from '../../../shared/views/start';
import { Loading, Problem } from '../../components/basics';

interface Props {
  status: DemoStatus;
  loading: string;
  removing: string;
}

export const isBusy = (status: DemoStatus): boolean =>
  status.state === 'loading' || status.state === 'removing';

/** What a job is doing right now, said in one line. */
export const DemoStatusLine = ({ status, loading, removing }: Props) => {
  if (status.state === 'loading') return <Loading label={loading} />;
  if (status.state === 'removing') return <Loading label={removing} />;
  if (status.state === 'failed')
    return <Problem message={status.message ?? 'This did not work. Try again.'} />;
  return status.message ? <Text>{status.message}</Text> : null;
};
