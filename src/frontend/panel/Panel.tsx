/**
 * The panel on a Jira work item. It appears only where something applies: the work item is
 * an incident with a sore spot, a follow-up, waiting work, or work that touches a sore spot.
 */
import React, { useState } from 'react';
import { Button, Inline, Stack, Text, TextArea } from '@forge/react';
import { age, plural } from '../../shared/format';
import type { IncidentPanel, PanelView } from '../../shared/views/panel';
import type { WaitingItem } from '../../shared/views/pressure';
import { call } from '../api';
import { Loading, Problem, Quiet, SampleTag, WorkItemLink } from '../components/basics';
import { Mark } from '../components/Mark';
import { Pressure } from '../components/Pressure';
import { CompactCard } from '../components/card/Card';
import { useLoad } from '../hooks/useLoad';
import { useViewerClock } from '../hooks/useViewerClock';
import { useOpenAppPage } from '../hooks/useOpenAppPage';
import type { OpenAppPage } from '../hooks/useOpenAppPage';
import { checkRoute, ROUTE } from '../links';
import { DEFINITION } from '../../shared/words';
import { Proofs } from './Proofs';

type Open = OpenAppPage;

const IncidentSection = ({ incident, open }: { incident: IncidentPanel; open: Open }) => (
  <Stack space="space.075">
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <Text weight="semibold">This incident left a sore spot</Text>
      <Mark state={incident.state} />
      <SampleTag world={incident.world} />
    </Inline>
    {incident.healedLine ? <Text>{incident.healedLine}</Text> : null}
    {incident.state !== 'healed' ? (
      <Text>{`${plural(incident.unfinished, 'follow-up')} still unfinished. Until they ship, the code says so.`}</Text>
    ) : null}
    <Inline>
      <Button spacing="compact" onClick={() => open(ROUTE.review(incident.soreSpotId))}>
        {incident.state === 'proposed' && incident.canReview
          ? 'Review this sore spot'
          : 'Open the sore spot'}
      </Button>
    </Inline>
  </Stack>
);

const Waiting = ({ items }: { items: WaitingItem[] }) => (
  <Stack space="space.050">
    {items.map((item) => (
      <Inline key={item.waitingFor.id} space="space.075" alignBlock="baseline" shouldWrap>
        <Text weight="semibold">Waiting for</Text>
        <WorkItemLink item={item.waitingFor} withTitle />
        <Quiet>{`for ${age(item.ageDays)}${item.stale ? ': stale, worth a second look' : ''}`}</Quiet>
      </Inline>
    ))}
    <Quiet>
      When the follow-up is deployed, Sore Spot comments here that this work can go ahead.
    </Quiet>
  </Stack>
);

/** Jira cannot see which files a work item's code changes, so a person can name them here. */
const NameFiles = ({ onCheck }: { onCheck: (paths: string[]) => void }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  if (!open) {
    return (
      <Inline>
        <Button appearance="subtle" spacing="compact" onClick={() => setOpen(true)}>
          Name the files this work changes
        </Button>
      </Inline>
    );
  }
  return (
    <Stack space="space.075">
      <TextArea
        aria-label="Files this work changes"
        placeholder="One file path per line"
        defaultValue={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Inline space="space.100">
        <Button spacing="compact" appearance="primary" onClick={() => onCheck(text.split('\n'))}>
          Check these files
        </Button>
      </Inline>
    </Stack>
  );
};

const Body = ({
  view,
  reload,
  open,
  onCheck,
}: {
  view: PanelView;
  reload: () => void;
  open: Open;
  onCheck: (paths: string[]) => void;
}) => (
  <Stack space="space.200">
    {view.incident ? <IncidentSection incident={view.incident} open={open} /> : null}
    {view.proofs.length ? <Proofs notes={view.proofs} /> : null}
    {view.pressure ? <Pressure panel={view.pressure} onChanged={reload} narrow /> : null}
    {view.waiting.length ? <Waiting items={view.waiting} /> : null}
    {view.check.cards.map((card) => (
      <CompactCard
        key={card.soreSpotId}
        card={card}
        workItemKey={view.workItem.key}
        onChanged={reload}
        onOpenReview={(id) => open(ROUTE.review(id))}
      />
    ))}
    {view.check.moreCount > 0 ? (
      <Quiet>{`${plural(view.check.moreCount, 'more sore spot')} matched.`}</Quiet>
    ) : null}
    {view.check.outcome === 'cure' ? (
      <Text>This work item is the follow-up: when it is deployed, the sore spot heals.</Text>
    ) : null}
    {view.pressure || view.incident ? null : <NameFiles onCheck={onCheck} />}
    <Inline>
      <Button
        appearance="subtle"
        spacing="compact"
        onClick={() => open(checkRoute({ workItem: view.workItem.key }))}
      >
        Check a change for this work item
      </Button>
    </Inline>
  </Stack>
);

export const Panel = () => {
  const open = useOpenAppPage();
  useViewerClock();
  const [paths, setPaths] = useState<string[]>([]);
  const { data, error, loading, reload } = useLoad(
    () => call('getPanel', { paths }),
    paths.join('|'),
  );
  if (loading && !data) return <Loading label="Checking this work item" />;
  if (error && !data) return <Problem message={error} />;
  if (!data) return null;
  const nothing =
    !data.incident &&
    !data.pressure &&
    !data.proofs.length &&
    !data.waiting.length &&
    !data.check.cards.length;
  return (
    <Stack space="space.150">
      <Problem message={error} />
      {nothing ? (
        <Quiet>
          No recorded incident has left a sore spot on this work. This does not mean the code is
          safe.
        </Quiet>
      ) : null}
      <Body view={data} reload={() => void reload()} open={open} onCheck={setPaths} />
      <Quiet>{DEFINITION}</Quiet>
    </Stack>
  );
};
