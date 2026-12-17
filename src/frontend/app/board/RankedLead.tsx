/**
 * What the ranked table says above and below itself. Above: one line, the next step, and a
 * "how this ranks" toggle that holds the definitions, the rule and any step that has to wait.
 * Below: the same ranking in Jira's own search.
 */
import React from 'react';
import { Button, Inline, Link, Stack, Text } from '@forge/react';
import { TO_REVIEW } from '../../../shared/reviewWords';
import { reviewNewSoreSpots } from '../../../shared/startWords';
import type { FollowUpPressure } from '../../../shared/views/pressure';
import { SENTENCE, TAB_LEAD } from '../../../shared/words';
import { Quiet } from '../../components/basics';
import { Disclosure } from '../../components/Disclosure';
import type { WaitingProps } from './NothingHit';
import { nothingHit, ProposalsWaiting, ZeroLine } from './NothingHit';

/** What waits for review, counted, with one button to the list; nothing when none waits. */
const ToReview = ({
  count = 0,
  allProposed,
  onReview,
}: {
  count?: number;
  allProposed: boolean;
  onReview?: () => void;
}) => {
  if (count === 0) return allProposed ? <Text>{SENTENCE.noneReviewedYet}</Text> : null;
  return (
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <Text>{allProposed ? SENTENCE.noneReviewedYet : TO_REVIEW.line(count)}</Text>
      {onReview ? (
        <Button spacing="compact" onClick={onReview}>
          {reviewNewSoreSpots(count)}
        </Button>
      ) : null}
    </Inline>
  );
};

interface LeadProps {
  rows: FollowUpPressure[];
  /** Every row is a proposal nobody has reviewed: said once here, not on every row. */
  allProposed: boolean;
  /** Sore spots waiting for their owner's review, and the tab that lists them. */
  toReview?: number;
  onReview?: () => void;
  waiting: WaitingProps;
}

/**
 * One line, then the toggle. Reviewing comes first, because nobody is warned until it is done;
 * otherwise what to do while nothing is hit. The other waits in the toggle.
 */
export const RankedLead = ({ rows, allProposed, toReview, onReview, waiting }: LeadProps) => {
  const reviewFirst = (toReview ?? 0) > 0 || allProposed;
  const zero = <ZeroLine rows={rows} {...waiting} />;
  return (
    <Stack space="space.100">
      {reviewFirst ? (
        <ToReview count={toReview} allProposed={allProposed} onReview={onReview} />
      ) : (
        zero
      )}
      {allProposed && !nothingHit(rows) ? (
        <ProposalsWaiting count={waiting.proposals} onOpen={waiting.onProposals} />
      ) : null}
      {rows.length > 0 ? (
        <Disclosure what="how this ranks">
          <Stack space="space.100">
            <Quiet>{TAB_LEAD.ranked}</Quiet>
            <Quiet>{SENTENCE.rankingRule}</Quiet>
            {reviewFirst ? zero : null}
          </Stack>
        </Disclosure>
      ) : null}
    </Stack>
  );
};

/** The same ranking, outside Sore Spot: any backlog, filter or JQL can sort by it. */
export const InJira = ({ href }: { href?: string }) =>
  href ? (
    <Text>
      <Link href={href} openNewTab>
        {SENTENCE.sortedInJira}
      </Link>
    </Text>
  ) : null;
