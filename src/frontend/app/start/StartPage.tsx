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
import { YourSite } from './FoundOnSite';
import { HowItWorks } from './HowItWorks';
import { Intro, WordsUsed } from './Intro';
import { OtherWorld } from './OtherWorld';
import { OwnIncident } from './OwnIncident';
import { SampleWorld } from './SampleWorld';
import { SwitchedOff } from './SwitchedOff';
import { TryRovo } from './TryRovo';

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
 * The first screen after installing, short enough to read in five seconds: the promise, the
 * loop in three cards, this site in one line, and the sample world as three steps that tick
 * themselves. Everything else is folded at the foot of the page.
 */
export const StartPage = () => {
  const navigate = useNavigate();
  const { data, error, loading, reload, setData } = useLoad(() => call('getStart'));
  const { busy, error: failed, run } = useRun();
  usePolling(reload, data !== undefined && isWorking(data));
  const { act, load, make } = startActions(run, setData);
  if (loading && !data) return <FirstLook />;
  if (!data) return <Problem message={error} />;
  const records = data.sample.state === 'ready' ? data.sample.records : undefined;
  return (
    <Stack space="space.300">
      <Problem message={failed ?? error} />
      <Stack space="space.200">
        <Intro />
        <HowItWorks />
        <WordsUsed />
      </Stack>
      <YourSite
        view={data}
        busy={busy}
        onScan={act('scanSite')}
        onOpenBoard={() => navigate(`${ROUTE.board}?world=real&tab=review`)}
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
        onOpenFollowUp={(id) => navigate(ROUTE.followUp(id))}
      />
      <Stack space="space.150">
        <OtherWorld
          status={data.sample}
          busy={busy}
          canManage={data.canManageSample}
          onLoad={load}
        />
        {records ? <TryRovo records={records} /> : null}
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
    </Stack>
  );
};
