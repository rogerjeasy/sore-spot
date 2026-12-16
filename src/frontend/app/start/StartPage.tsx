import React from 'react';
import { Stack, Text } from '@forge/react';
import { useNavigate } from '@forge/react/router';
import type { ApiName } from '../../../shared/api';
import { FIRST_LOOK, scanLead } from '../../../shared/startWords';
import type { OwnIncidentInput, SampleWorldId, StartView } from '../../../shared/views/start';
import { call } from '../../api';
import { Loading, Problem } from '../../components/basics';
import { useLoad } from '../../hooks/useLoad';
import { usePolling } from '../../hooks/usePolling';
import { useRun } from '../../hooks/useRun';
import { checkRoute, ROUTE } from '../../links';
import { isBusy } from './DemoStatusLine';
import { FoundOnSite, ScanNote } from './FoundOnSite';
import { HowItWorks } from './HowItWorks';
import { Intro } from './Intro';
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

/** Where a project for your own incident can come from when the list is empty. */
const sampleFor = (view: StartView) => ({
  loading: view.sample.state === 'loading',
  canLoad: view.canManageSample && ['absent', 'failed'].includes(view.sample.state),
});

/** What the buttons on this page call. Each answer is the page's new view. */
const startActions = (
  run: (work: () => Promise<void>) => Promise<unknown>,
  setData: (view: StartView) => void,
) => ({
  act: (name: StartCall) => () => void run(async () => setData(await call(name))),
  load: (world: SampleWorldId) =>
    void run(async () => setData(await call('loadSample', { world }))),
  make: (input: OwnIncidentInput) =>
    void run(async () => setData(await call('makeOwnIncident', input))),
});

/**
 * The first screen after installing: what Sore Spot does, what was found, and ways to try it.
 * A site with incidents leads with them. An empty one leads with the sample world, and says
 * what the scan found in one line instead of a row of zeros.
 */
export const StartPage = () => {
  const navigate = useNavigate();
  const { data, error, loading, reload, setData } = useLoad(() => call('getStart'));
  const { busy, error: failed, run } = useRun();
  usePolling(reload, data !== undefined && isWorking(data));
  const { act, load, make } = startActions(run, setData);
  if (loading && !data) return <FirstLook />;
  if (!data) return <Problem message={error} />;
  const found = scanLead(data.scan, data.recurrence !== undefined) === 'found';
  const sample = (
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
  );
  return (
    <Stack space="space.300">
      <Problem message={failed ?? error} />
      <Stack space="space.200">
        <Intro />
        {found ? null : <ScanNote view={data} busy={busy} onScan={act('scanSite')} />}
      </Stack>
      {found ? (
        <FoundOnSite
          view={data}
          busy={busy}
          onScan={act('scanSite')}
          onOpenBoard={() => navigate(`${ROUTE.board}?world=real`)}
          onOpenFollowUp={(id) => navigate(ROUTE.followUp(id))}
        />
      ) : (
        sample
      )}
      <HowItWorks />
      {found ? sample : null}
      <OwnIncident
        status={data.own}
        progress={data.ownProgress}
        projects={data.projects}
        sample={sampleFor(data)}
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
