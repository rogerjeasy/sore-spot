/**
 * What the ranked table says above itself while nothing has hit any follow-up yet: on a site's
 * own records, the next step, read from the same records as Start here.
 */
import React from 'react';
import { Button, Inline, Stack, Text } from '@forge/react';
import { nothingHitNext } from '../../../shared/nothingHit';
import { PROPOSALS } from '../../../shared/proposalWords';
import type { FollowUpPressure } from '../../../shared/views/pressure';
import { SENTENCE } from '../../../shared/words';

export const nothingHit = (rows: readonly FollowUpPressure[]): boolean =>
  rows.every((pressure) => pressure.runInto === 0);

/** The one action when files wait for this person: nothing is hit until they are approved. */
export const ProposalsWaiting = ({ count, onOpen }: { count?: number; onOpen?: () => void }) =>
  count && onOpen ? (
    <Inline>
      <Button appearance="primary" onClick={onOpen}>
        {PROPOSALS.action(count)}
      </Button>
    </Inline>
  ) : null;

export interface WaitingProps {
  onPair?: () => void;
  proposals?: number;
  onProposals?: () => void;
  /** Whether a code host is paired and backfill ran, as Start here reads them. */
  codeHost?: { paired: boolean; backfillRan: boolean };
}

/**
 * On a site's own records, nothing hit yet: the next step, read from the same records as Start
 * here, so a step it marks done is never asked for again.
 */
const NothingHitOnSite = ({ onPair, proposals, onProposals, codeHost }: WaitingProps) => {
  const next = nothingHitNext({ ...codeHost, proposals });
  const onClick =
    next.action === 'pair' ? onPair : next.action === 'proposals' ? onProposals : undefined;
  return (
    <Stack space="space.075">
      <Text>{next.line}</Text>
      {next.button && onClick ? (
        <Inline>
          <Button appearance="primary" onClick={onClick}>
            {next.button}
          </Button>
        </Inline>
      ) : null}
    </Stack>
  );
};

interface ZeroLineProps extends WaitingProps {
  rows: FollowUpPressure[];
}

/** Times hit is zero everywhere: nothing has been checked yet, which is worth saying. */
export const ZeroLine = ({ rows, ...waiting }: ZeroLineProps) => {
  if (rows.length === 0 || !nothingHit(rows)) return null;
  return rows[0]?.world === 'real' ? (
    <NothingHitOnSite {...waiting} />
  ) : (
    <Text>{SENTENCE.nobodyRanIntoYet}</Text>
  );
};
