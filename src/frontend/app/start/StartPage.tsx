import React from 'react';
import { Stack, Text } from '@forge/react';
import { useNavigate } from '@forge/react/router';
import type { ApiName } from '../../../shared/api';
import { FIRST_LOOK } from '../../../shared/startWords';
import type { OwnIncidentInput, SampleWorldId, StartView } from '../../../shared/views/start';
import { call } from '../../api';
import { Loading, Problem } from '../../components/basics';
import { useLoad } from '../../hooks/useLoad';
import { usePolling } from '../../hooks/usePolling';
import { useRun } from '../../hooks/useRun';
import { checkRoute, ROUTE } from '../../links';
import { isBusy } from './DemoStatusLine';
import { FoundOnSite } from './FoundOnSite';
import { HowItWorks } from './HowItWorks';
import { OwnIncident } from './OwnIncident';
import { SampleWorld } from './SampleWorld';
import { SwitchedOff } from './SwitchedOff';

type StartCall = Extract<ApiName, 'scanSite' | 'removeSample' | 'removeOwnIncident'>;

const isWorking = (view: StartView): boolean =>
  isBusy(view.sample) ||
  isBusy(view.own) ||
  view.scan.status === 'running' ||
  view.scan.status === 'never';

/** The first visit waits while Sore Spot gets ready: it says what it is doing, and for how long. */
const FirstLook = () => (
  <Stack space="space.100">
    <Loading label={FIRST_LOOK.spinner} />
    <Text>{FIRST_LOOK.detail}</Text>
  </Stack>
);

/** The first screen after installing: what was found, the sample world, and your own incident. */
export const StartPage = () => {
  const navigate = useNavigate();
  const { data, error, loading, reload, setData } = useLoad(() => call('getStart'));
  const { busy, error: failed, run } = useRun();
  usePolling(reload, data !== undefined && isWorking(data));
  const act = (name: StartCall) => () => void run(async () => setData(await call(name)));
  const load = (world: SampleWorldId) =>
    void run(async () => setData(await call('loadSample', { world })));
  const make = (input: OwnIncidentInput) =>
    void run(async () => setData(await call('makeOwnIncident', input)));
  if (loading && !data) return <FirstLook />;
  if (!data) return <Problem message={error} />;
  return (
    <Stack space="space.300">
      <Problem message={failed ?? error} />
      <HowItWorks />
      <FoundOnSite
        view={data}
        busy={busy}
        onScan={act('scanSite')}
        onOpenBoard={() => navigate(`${ROUTE.board}?world=real`)}
        onOpenFollowUp={(id) => navigate(ROUTE.followUp(id))}
      />
      <SampleWorld
        status={data.sample}
        progress={data.sampleProgress}
        busy={busy}
        canManage={data.canManageSample}
        onLoad={load}
        onRemove={act('removeSample')}
        onCheck={(prefill) => navigate(checkRoute(prefill))}
        onOpenBoard={() => navigate(`${ROUTE.board}?world=sample`)}
      />
      <OwnIncident
        status={data.own}
        progress={data.ownProgress}
        projects={data.projects}
        sample={{
          loading: data.sample.state === 'loading',
          canLoad: data.canManageSample && ['absent', 'failed'].includes(data.sample.state),
        }}
        busy={busy}
        onMake={make}
        onRemove={act('removeOwnIncident')}
        onReview={(soreSpotId) => navigate(ROUTE.review(soreSpotId))}
        onCheck={() => navigate(ROUTE.check)}
        onOpenFollowUp={(followUpId) => navigate(ROUTE.followUp(followUpId))}
      />
      <SwitchedOff notes={data.switchedOff} />
    </Stack>
  );
};
