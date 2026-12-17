import React, { useState } from 'react';
import { Box, Heading, Inline, Stack, Tab, TabList, TabPanel, Tabs, Text } from '@forge/react';
import { useLocation, useNavigate } from '@forge/react/router';
import type { World } from '../../../shared/domain';
import type { BoardView } from '../../../shared/views/board';
import { soreSpotsTab } from '../../../shared/tableWords';
import { EMPTY, SENTENCE, TAB_LEAD } from '../../../shared/words';
import { call } from '../../api';
import { Loading, Problem, Quiet } from '../../components/basics';
import { Disclosure } from '../../components/Disclosure';
import { Section } from '../../components/Section';
import { useLoad } from '../../hooks/useLoad';
import { ROUTE } from '../../links';
import type { NumberQuestion } from './NumberRowsDialog';
import { NumberRowsDialog } from './NumberRowsDialog';
import { CameBackDialog } from './CameBackDialog';
import { healedCount, HistoryList, SoreSpotList, WaitingList } from './lists';
import { Headline } from './Headline';
import { HurtsMost } from './HurtsMost';
import { More } from './More';
import { Numbers, WorldSwitch } from './Numbers';

const worldIn = (search: string): World | undefined => {
  const match = /world=(real|sample)/.exec(search);
  return match ? (match[1] as World) : undefined;
};

/** The tab a link asks for: "?tab=review" opens the sore spots, with those to review first. */
const SORE_SPOTS_TAB = 2;
const tabIn = (search: string): number => (/tab=review/.test(search) ? SORE_SPOTS_TAB : 0);

/** Proposed and open sore spots in one place: what to review first, then what speaks now. */
const SoreSpotsPanel = ({ board, onOpen }: { board: BoardView; onOpen: (id: string) => void }) => (
  <Stack space="space.300">
    <Quiet>{SENTENCE.soreSpotsLead}</Quiet>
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
    {board.open.length === 0 && board.toReview.length ? (
      // Nothing open yet: one quiet line, not an empty "Open (0)" table under the list to review.
      <Quiet>{EMPTY.open}</Quiet>
    ) : (
      <Stack space="space.100">
        <Heading size="xsmall" as="h3">{`Open (${board.open.length})`}</Heading>
        <SoreSpotList items={board.open} empty={EMPTY.open} action="Open" onOpen={onOpen} />
      </Stack>
    )}
  </Stack>
);

interface ListsProps {
  board: BoardView;
  tab: number;
  onTab: (tab: number) => void;
  onChanged: () => void;
  onCameBack: (followUpId: string) => void;
}

/** Four lists that matter, and one tab of evidence for whoever wants to dig. */
const Lists = ({ board, tab, onTab, onChanged, onCameBack }: ListsProps) => {
  const navigate = useNavigate();
  const review = (soreSpotId: string) => navigate(ROUTE.review(soreSpotId));
  const followUp = (id: string) => navigate(ROUTE.followUp(id));
  return (
    <Tabs id="board-lists" selected={tab} onChange={onTab}>
      <TabList>
        <Tab>{`Ranked (${board.hurtsMost.length})`}</Tab>
        <Tab>{`Waiting (${board.waiting.length})`}</Tab>
        <Tab>{soreSpotsTab(board.open.length, board.toReview.length)}</Tab>
        <Tab>{`Healed (${healedCount(board.history)})`}</Tab>
        <Tab>More</Tab>
      </TabList>
      <TabPanel>
        <Stack space="space.100">
          <Box paddingBlockStart="space.100" />
          <Quiet>{TAB_LEAD.ranked}</Quiet>
          <HurtsMost
            rows={board.hurtsMost}
            onOpen={followUp}
            backlogSearch={board.backlogSearch}
            onPair={() => navigate(ROUTE.pairing)}
            onCameBack={onCameBack}
            proposals={board.proposalsWaiting}
            codeHost={board.codeHost}
            onProposals={() => navigate(ROUTE.proposals)}
            toReview={board.toReview.length}
            onReview={() => onTab(SORE_SPOTS_TAB)}
          />
          <Disclosure what="how this is ranked">
            <Quiet>{SENTENCE.rankingRule}</Quiet>
          </Disclosure>
        </Stack>
      </TabPanel>
      <TabPanel>
        <WaitingList items={board.waiting} />
      </TabPanel>
      <TabPanel>
        <SoreSpotsPanel board={board} onOpen={review} />
      </TabPanel>
      <TabPanel>
        <Stack space="space.100">
          <Quiet>{TAB_LEAD.healed}</Quiet>
          <HistoryList items={board.history} onOpen={review} />
        </Stack>
      </TabPanel>
      <TabPanel>
        <More board={board} onOpenReview={review} onOpenFollowUp={followUp} onChanged={onChanged} />
      </TabPanel>
    </Tabs>
  );
};

const isEmpty = (board: BoardView): boolean =>
  board.worlds.every((summary) => summary.soreSpots === 0);

/** The home of the reliability lead: what to ship next, three numbers, and the ranked list. */
export const BoardPage = () => {
  const { search } = useLocation();
  const [world, setWorld] = useState<World | undefined>(worldIn(search));
  const { data, error, loading, reload } = useLoad(() => call('getBoard', { world }), world ?? '');
  const [question, setQuestion] = useState<NumberQuestion>();
  const [cameBack, setCameBack] = useState<string>();
  const [tab, setTab] = useState(tabIn(search));
  const navigate = useNavigate();
  if (loading && !data) return <Loading label="Counting" />;
  if (!data) return <Problem message={error} />;
  return (
    <Section
      lead="The follow-up to ship next, and why. It ranks work, never people."
      aside={<WorldSwitch board={data} onChoose={setWorld} />}
    >
      <Problem message={error} />
      {isEmpty(data) ? <Text>{EMPTY.board}</Text> : null}
      <Headline board={data} onOpen={(id) => navigate(ROUTE.followUp(id))} />
      <Numbers board={data} onAsk={setQuestion} onTab={setTab} />
      <Inline>{loading ? <Loading label="Counting" /> : null}</Inline>
      <Lists
        board={data}
        tab={tab}
        onTab={setTab}
        onChanged={() => void reload()}
        onCameBack={setCameBack}
      />
      {question ? (
        <NumberRowsDialog question={question} onClose={() => setQuestion(undefined)} />
      ) : null}
      {cameBack ? (
        <CameBackDialog followUpId={cameBack} onClose={() => setCameBack(undefined)} />
      ) : null}
    </Section>
  );
};
