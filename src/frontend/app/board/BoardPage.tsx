import React, { useState } from 'react';
import {
  Button,
  ButtonGroup,
  Heading,
  Inline,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
} from '@forge/react';
import { useLocation, useNavigate } from '@forge/react/router';
import type { World } from '../../../shared/domain';
import { days, wordFor } from '../../../shared/format';
import type { BoardView } from '../../../shared/views/board';
import { EMPTY, SENTENCE } from '../../../shared/words';
import { call } from '../../api';
import { Loading, Problem, Quiet, SampleTag } from '../../components/basics';
import { Section } from '../../components/Section';
import { Stat, StatRow } from '../../components/Stat';
import { useLoad } from '../../hooks/useLoad';
import { ROUTE } from '../../links';
import type { NumberQuestion } from './NumberRowsDialog';
import { NumberRowsDialog } from './NumberRowsDialog';
import { HistoryList, HurtsMost, SoreSpotList, WaitingList } from './lists';
import { Attention, attentionCount } from './Attention';
import { RepeatsList } from './RepeatsList';
import { Stopgaps } from './Stopgaps';
import { Debt } from './Debt';
import { Headline } from './Headline';
import { Recurring } from '../../components/Recurring';

const WORLD_NAME: Record<World, string> = { real: 'This site', sample: 'Sample world' };

const worldIn = (search: string): World | undefined => {
  const match = /world=(real|sample)/.exec(search);
  return match ? (match[1] as World) : undefined;
};

/** Real and sample records never mix in a count, so the board shows one world at a time. */
const WorldSwitch = ({
  board,
  onChoose,
}: {
  board: BoardView;
  onChoose: (world: World) => void;
}) => {
  const present = board.worlds.filter(
    (summary) => summary.soreSpots > 0 || summary.world === board.world,
  );
  if (present.length < 2) return <SampleTag world={board.world} />;
  return (
    <ButtonGroup label="Which records the board shows">
      {present.map((summary) => (
        <Button
          key={summary.world}
          isSelected={summary.world === board.world}
          onClick={() => onChoose(summary.world)}
        >
          {WORLD_NAME[summary.world]}
        </Button>
      ))}
    </ButtonGroup>
  );
};

/** The tabs a number on top opens: its own rows. */
const TAB = { hurtsMost: 0, waiting: 1 } as const;

const Numbers = ({
  board,
  onAsk,
  onTab,
}: {
  board: BoardView;
  onAsk: (question: NumberQuestion) => void;
  onTab: (tab: number) => void;
}) => {
  const { numbers, world } = board;
  const oldest =
    numbers.oldestDays === undefined
      ? undefined
      : `The oldest has been open ${days(numbers.oldestDays)}.`;
  return (
    <StatRow>
      <Stat
        value={numbers.unfinishedFollowUps}
        label={`unfinished ${wordFor(numbers.unfinishedFollowUps, 'follow-up')}`}
        note={oldest}
        onOpen={() => onTab(TAB.hurtsMost)}
      />
      <Stat
        value={numbers.workWaiting}
        label={`${wordFor(numbers.workWaiting, 'piece')} of work waiting, across all follow-ups`}
        onOpen={() => onTab(TAB.waiting)}
      />
      <Stat
        value={numbers.plansChanged}
        label={`${wordFor(numbers.plansChanged, 'plan')} changed in the last 30 days`}
        note="Each one is a change that would have brought an incident back. Open the rows."
        onOpen={() => onAsk({ kind: 'plans_changed', world })}
      />
    </StatRow>
  );
};

interface ListsProps {
  board: BoardView;
  tab: number;
  onTab: (tab: number) => void;
  onChanged: () => void;
}

const HurtsPanel = ({ board }: { board: BoardView }) => {
  const navigate = useNavigate();
  return (
    <Stack space="space.100">
      <Quiet>{SENTENCE.rankingRule}</Quiet>
      <HurtsMost rows={board.hurtsMost} onOpen={(id) => navigate(ROUTE.followUp(id))} />
    </Stack>
  );
};

/** Proposed and open sore spots in one place: what to review first, then what speaks now. */
const SoreSpotsPanel = ({ board, onOpen }: { board: BoardView; onOpen: (id: string) => void }) => (
  <Stack space="space.300">
    {board.toReview.length ? (
      <Stack space="space.100">
        <Heading size="xsmall" as="h3">{`To review (${board.toReview.length})`}</Heading>
        <SoreSpotList
          items={board.toReview}
          empty={EMPTY.toReview}
          action="Review"
          onOpen={onOpen}
        />
      </Stack>
    ) : null}
    <Stack space="space.100">
      <Heading size="xsmall" as="h3">{`Open (${board.open.length})`}</Heading>
      <SoreSpotList
        items={board.open}
        empty="No sore spot is open."
        action="Open"
        onOpen={onOpen}
      />
    </Stack>
  </Stack>
);

const Lists = ({ board, tab, onTab, onChanged }: ListsProps) => {
  const navigate = useNavigate();
  const review = (soreSpotId: string) => navigate(ROUTE.review(soreSpotId));
  const needsALook = attentionCount(board.attention);
  const spots = board.toReview.length + board.open.length;
  return (
    <Tabs id="board-lists" selected={tab} onChange={onTab}>
      <TabList>
        <Tab>{`What hurts most (${board.hurtsMost.length})`}</Tab>
        <Tab>{`Waiting (${board.waiting.length})`}</Tab>
        <Tab>{`Sore spots (${spots})`}</Tab>
        <Tab>{`History (${board.history.length})`}</Tab>
        <Tab>{`Repeats (${board.repeats.length})`}</Tab>
        {needsALook ? <Tab>{`Needs a look (${needsALook})`}</Tab> : null}
      </TabList>
      <TabPanel>
        <HurtsPanel board={board} />
      </TabPanel>
      <TabPanel>
        <WaitingList items={board.waiting} />
      </TabPanel>
      <TabPanel>
        <SoreSpotsPanel board={board} onOpen={review} />
      </TabPanel>
      <TabPanel>
        <Stack space="space.200">
          <Stopgaps notes={board.stopgaps} onChanged={onChanged} />
          <HistoryList items={board.history} onOpen={review} />
        </Stack>
      </TabPanel>
      <TabPanel>
        <Stack space="space.100">
          <Quiet>{SENTENCE.repeatsRule}</Quiet>
          <RepeatsList items={board.repeats} onOpen={review} />
        </Stack>
      </TabPanel>
      {needsALook ? (
        <TabPanel>
          <Attention view={board.attention} onOpen={review} />
        </TabPanel>
      ) : null}
    </Tabs>
  );
};

const isEmpty = (board: BoardView): boolean =>
  board.worlds.every((summary) => summary.soreSpots === 0);

/** The home of the reliability lead: three numbers and the lists behind them. */
export const BoardPage = () => {
  const { search } = useLocation();
  const [world, setWorld] = useState<World | undefined>(worldIn(search));
  const { data, error, loading, reload } = useLoad(() => call('getBoard', { world }), world ?? '');
  const [question, setQuestion] = useState<NumberQuestion>();
  const [tab, setTab] = useState(0);
  const navigate = useNavigate();
  if (loading && !data) return <Loading label="Counting" />;
  if (!data) return <Problem message={error} />;
  return (
    <Section
      title="The board"
      lead="What unfinished incident follow-ups are costing, counted at the code. It never ranks people or teams."
      aside={<WorldSwitch board={data} onChoose={setWorld} />}
    >
      <Problem message={error} />
      {isEmpty(data) ? <Text>{EMPTY.board}</Text> : null}
      <Headline board={data} onOpen={(id) => navigate(ROUTE.followUp(id))} />
      <Numbers board={data} onAsk={setQuestion} onTab={setTab} />
      {data.recurrence ? (
        <Recurring view={data.recurrence} onOpenFollowUp={(id) => navigate(ROUTE.followUp(id))} />
      ) : null}
      <Debt points={data.debt} held={data.held} />
      <Inline>{loading ? <Loading label="Counting" /> : null}</Inline>
      <Lists board={data} tab={tab} onTab={setTab} onChanged={() => void reload()} />
      {question ? (
        <NumberRowsDialog question={question} onClose={() => setQuestion(undefined)} />
      ) : null}
    </Section>
  );
};
