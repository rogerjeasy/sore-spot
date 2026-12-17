import React, { useState } from 'react';
import { Button, Inline, Stack } from '@forge/react';
import { useNavigate, useParams } from '@forge/react/router';
import { call } from '../../api';
import { Loading, Problem } from '../../components/basics';
import { Pressure } from '../../components/Pressure';
import { useLoad } from '../../hooks/useLoad';
import { ROUTE } from '../../links';
import type { NumberQuestion } from '../board/NumberRowsDialog';
import { NumberRowsDialog } from '../board/NumberRowsDialog';
import { Assign } from '../board/Assign';

/** One follow-up's pressure inside the app: the same panel its Jira work item carries. */
export const FollowUpPage = () => {
  const navigate = useNavigate();
  const { followUpId = '' } = useParams();
  const { data, error, loading, reload } = useLoad(
    () => call('getFollowUp', { followUpId }),
    followUpId,
  );
  const [question, setQuestion] = useState<NumberQuestion>();
  if (loading && !data) return <Loading label="Counting" />;
  if (!data) return <Problem message={error} />;
  const ask = (kind: NumberQuestion['kind']) => () =>
    setQuestion({ kind, world: data.world, followUpId });
  return (
    <Stack space="space.200">
      <Inline space="space.100" shouldWrap>
        <Button appearance="subtle" onClick={() => navigate(ROUTE.board)}>
          Back to Follow-ups
        </Button>
        {/* Offered only when there is something to open. */}
        {data.runInto > 0 ? (
          <Button onClick={ask('run_into')}>Open the work that hit it</Button>
        ) : null}
        {data.plansChanged > 0 ? (
          <Button onClick={ask('plans_changed')}>Open the plans that changed</Button>
        ) : null}
        {data.done || data.declined ? null : <Assign followUpId={followUpId} />}
      </Inline>
      <Problem message={error} />
      <Pressure panel={data} onChanged={() => void reload()} />
      {question ? (
        <NumberRowsDialog question={question} onClose={() => setQuestion(undefined)} />
      ) : null}
    </Stack>
  );
};
