/**
 * The panel on a Jira work item. It appears only where something applies: the work item is
 * an incident with a sore spot, a follow-up, waiting work, or work that touches a sore spot.
 */
import React, { useState } from 'react';
import { Button, Heading, Inline, Stack, Text, TextArea } from '@forge/react';
import { age, plural } from '../../shared/format';
import { afterShipping, wasWaitingLine } from '../../shared/healingWords';
import type { CardView } from '../../shared/views/card';
import type { IncidentPanel, PanelView } from '../../shared/views/panel';
import type { WaitingItem } from '../../shared/views/pressure';
import { PANEL_CHECK } from '../../shared/words';
import { call } from '../api';
import { Loading, Problem, Quiet, WorkItemLink } from '../components/basics';
import { Mark } from '../components/Mark';
import { Pressure } from '../components/Pressure';
import { CompactCard } from '../components/card/Card';
import { useLoad } from '../hooks/useLoad';
import { useViewerClock } from '../hooks/useViewerClock';
import { useOpenAppPage } from '../hooks/useOpenAppPage';
import type { OpenAppPage } from '../hooks/useOpenAppPage';
import { checkRoute, ROUTE } from '../links';
import { ConfirmAll, confirmsTogether } from './ConfirmAll';
import { Proofs } from './Proofs';
import { needsAnAnswer, Verdict } from './Verdict';

type Open = OpenAppPage;

/** This work item is one of the card's own unfinished follow-ups. */
const isFollowUpOf = (card: CardView, key: string): boolean =>
  card.story?.stillOpen.some((line) => line.key === key) ?? false;

/** On an incident's own work item, opening its sore spot is the panel's one primary action. */
const IncidentSection = ({ incident, open }: { incident: IncidentPanel; open: Open }) => (
  <Stack space="space.075">
    <Inline space="space.075" alignBlock="center" shouldWrap>
      <Mark state={incident.state} />
    </Inline>
    {incident.healedLine ? <Text>{incident.healedLine}</Text> : null}
    <Inline>
      <Button appearance="primary" onClick={() => open(ROUTE.review(incident.soreSpotId))}>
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
  </Stack>
);

interface CheckFilesProps {
  /** Names files in place; absent where the panel already says what this work item is. */
  onCheck?: (paths: string[]) => void;
  onPage: () => void;
  /** The panel's one primary action, when nothing else on it asks for one. */
  primary: boolean;
}

/**
 * Jira cannot see which files a work item's code changes, so a person names them. One button:
 * it opens a field here, or, on a follow-up or an incident whose panel is already full, the
 * Check page.
 */
const CheckFiles = ({ onCheck, onPage, primary }: CheckFilesProps) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  if (!open || !onCheck) {
    return (
      <Inline>
        <Button
          appearance={primary ? 'primary' : 'default'}
          onClick={() => (onCheck ? setOpen(true) : onPage())}
        >
          {PANEL_CHECK.button}
        </Button>
      </Inline>
    );
  }
  return (
    <Stack space="space.075">
      <TextArea
        aria-label={PANEL_CHECK.field}
        placeholder={PANEL_CHECK.placeholder}
        defaultValue={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Button spacing="compact" appearance="primary" onClick={() => onCheck(text.split('\n'))}>
          {PANEL_CHECK.submit}
        </Button>
        <Button appearance="subtle" spacing="compact" onClick={onPage}>
          {PANEL_CHECK.onPage}
        </Button>
      </Inline>
    </Stack>
  );
};

/**
 * One primary action per state: open the incident's sore spot, record the deployment of a
 * follow-up, record an answer, confirm the answers, or, when nothing else asks, check files.
 */
const checkIsPrimary = (view: PanelView): boolean =>
  !view.incident && !view.pressure && !needsAnAnswer(view) && !confirmsTogether(view.check.cards);

/**
 * The sore spots this work's change touches. Once its follow-up has shipped they belong to other
 * incidents, so they sit under a neutral heading, with a grey mark, after the news that it healed.
 */
const OtherCards = ({
  view,
  reload,
  open,
}: {
  view: PanelView;
  reload: () => void;
  open: Open;
}) => {
  const { heading, calm } = afterShipping(view);
  if (view.check.cards.length === 0) return null;
  return (
    <Stack space="space.100">
      {heading ? (
        <Heading size="xxsmall" as="h3">
          {heading}
        </Heading>
      ) : null}
      {view.check.cards.map((card) => (
        <CompactCard
          key={card.soreSpotId}
          card={card}
          workItemKey={view.workItem.key}
          isCure={isFollowUpOf(card, view.workItem.key)}
          onChanged={reload}
          onOpenReview={(id) => open(ROUTE.review(id))}
          confirmedTogether
          pullRequests={view.check.pullRequestChoices}
          heads={view.check.waitingHeads}
          tokens={view.check.waitingTokens}
          calm={calm}
        />
      ))}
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
    <Verdict view={view} />
    <ConfirmAll
      cards={view.check.cards}
      onChanged={reload}
      pullRequests={view.check.pullRequestChoices}
      heads={view.check.waitingHeads}
      tokens={view.check.waitingTokens}
    />
    {view.incident ? <IncidentSection incident={view.incident} open={open} /> : null}
    {view.proofs.length ? <Proofs notes={view.proofs} /> : null}
    {view.pressure ? <Pressure panel={view.pressure} onChanged={reload} narrow /> : null}
    {view.waiting.length ? <Waiting items={view.waiting} /> : null}
    <OtherCards view={view} reload={reload} open={open} />
    {view.check.moreCount > 0 ? (
      <Quiet>{`${plural(view.check.moreCount, 'more sore spot')} matched.`}</Quiet>
    ) : null}
    <CheckFiles
      onCheck={view.pressure || view.incident ? undefined : onCheck}
      onPage={() => open(checkRoute({ workItem: view.workItem.key }))}
      primary={checkIsPrimary(view)}
    />
  </Stack>
);

const isEmpty = (view: PanelView): boolean =>
  !view.incident &&
  !view.pressure &&
  !view.proofs.length &&
  !view.waiting.length &&
  !view.check.cards.length;

/**
 * What the panel says when nothing asks anything: that a follow-up it waited for shipped and
 * let it go, rather than "no sore spot", which would lose that it was held. Otherwise that no
 * recorded incident left a sore spot here, which never means the code is safe.
 */
const Quietly = ({ view }: { view: PanelView }) => {
  const wasWaiting = view.wasWaiting ?? [];
  if (wasWaiting.length)
    return (
      <>
        {wasWaiting.map((item) => (
          <Quiet key={item.followUp.id}>{wasWaitingLine(item.followUp.key, item.shippedAt)}</Quiet>
        ))}
      </>
    );
  return isEmpty(view) ? (
    <Quiet>
      No recorded incident has left a sore spot on this work. This does not mean the code is safe.
    </Quiet>
  ) : null;
};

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
  return (
    <Stack space="space.150">
      <Problem message={error} />
      <Quietly view={data} />
      <Body view={data} reload={() => void reload()} open={open} onCheck={setPaths} />
    </Stack>
  );
};
