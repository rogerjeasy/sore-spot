/**
 * "Your site": what Sore Spot found among this site's own incidents, in numbers and one
 * button. Nothing here is sample data. How the site is read is folded away.
 */
import React from 'react';
import { Box, Button, Heading, Inline, LoadingButton, Stack, Text, Tooltip } from '@forge/react';
import { age, wordFor } from '../../../shared/format';
import { PROPOSALS } from '../../../shared/proposalWords';
import {
  READING_SITE,
  reviewNewSoreSpots,
  scanLine,
  SORE_SPOT_IN_A_LINE,
} from '../../../shared/startWords';
import { STATE_TIP } from '../../../shared/words';
import type { ScanView, StartView } from '../../../shared/views/start';
import { Loading, Quiet } from '../../components/basics';
import { Disclosure } from '../../components/Disclosure';
import { Recurring } from '../../components/Recurring';
import { Stat, StatRow } from '../../components/Stat';
import { grow, surface } from '../../components/styles';

interface Props {
  view: StartView;
  busy: boolean;
  onScan: () => void;
  onOpenBoard: () => void;
  /** Opens every proposed file waiting for this person. */
  onOpenProposals: () => void;
  onOpenFollowUp: (followUpId: string) => void;
}

/** The counts, drawn only when there is something unfinished to count. */
const Found = ({ scan }: { scan: ScanView }) => (
  <StatRow>
    <Stat
      compact
      value={scan.incidentsFound}
      label={`resolved ${wordFor(scan.incidentsFound, 'incident')} with linked work`}
    />
    <Stat
      compact
      value={scan.withUnfinished}
      label={`${wordFor(scan.withUnfinished, 'incident')} with an unfinished follow-up`}
    />
    {scan.oldestDays === undefined ? null : (
      <Stat compact value={age(scan.oldestDays)} label="the oldest unfinished one" />
    )}
  </StatRow>
);

const quoted = (names: readonly string[]): string => names.map((name) => `“${name}”`).join(', ');

/** How this site's records are read, in one short line. */
const marksOf = (view: StartView): string => {
  const { marking } = view;
  const incident = quoted([...marking.incidentTypes, ...marking.incidentLabels]);
  const followUp = quoted([
    ...marking.followUpLabels.slice(0, 1),
    ...marking.followUpTypes.slice(-1),
  ]);
  return `Incidents: ${incident}. Follow-ups: linked work marked ${followUp}. Change this under Settings.`;
};

const HowRead = ({ view }: { view: StartView }) => (
  <Disclosure what="how this site is read">
    <Stack space="space.050">
      <Quiet>{marksOf(view)}</Quiet>
      {view.scan.capped ? (
        <Quiet>Only the most recent incidents were read. The limit is set under Settings.</Quiet>
      ) : null}
      {view.canScan ? null : <Quiet>A Jira admin can read the site again.</Quiet>}
    </Stack>
  </Disclosure>
);

export const YourSite = ({
  view,
  busy,
  onScan,
  onOpenBoard,
  onOpenProposals,
  onOpenFollowUp,
}: Props) => {
  const { scan } = view;
  const unfinished = scan.withUnfinished > 0;
  // Files waiting for this person come first: until they are approved, nothing is hit.
  const proposals = view.proposalsWaiting ?? 0;
  const reading = scan.status === 'running' || scan.status === 'never';
  return (
    <Box xcss={surface}>
      <Stack space="space.150">
        <Inline space="space.200" alignBlock="center" spread="space-between" shouldWrap>
          <Box xcss={grow}>
            <Stack space="space.050">
              <Heading size="xsmall" as="h3">
                Your site
              </Heading>
              {reading ? <Loading label={READING_SITE.spinner} /> : <Text>{scanLine(scan)}</Text>}
              {unfinished ? <Quiet>{SORE_SPOT_IN_A_LINE}</Quiet> : null}
            </Stack>
          </Box>
          <Inline space="space.100" shouldWrap>
            {proposals > 0 ? (
              <Button appearance="primary" onClick={onOpenProposals}>
                {PROPOSALS.action(proposals)}
              </Button>
            ) : null}
            {unfinished ? (
              <Tooltip content={STATE_TIP.proposed}>
                <Button appearance={proposals > 0 ? 'default' : 'primary'} onClick={onOpenBoard}>
                  {reviewNewSoreSpots(scan.withUnfinished)}
                </Button>
              </Tooltip>
            ) : null}
            {view.canScan ? (
              <LoadingButton isLoading={busy} onClick={onScan}>
                Read again
              </LoadingButton>
            ) : null}
          </Inline>
        </Inline>
        {unfinished ? <Found scan={scan} /> : null}
        {view.recurrence ? (
          <Recurring view={view.recurrence} onOpenFollowUp={onOpenFollowUp} />
        ) : null}
        <HowRead view={view} />
      </Stack>
    </Box>
  );
};
