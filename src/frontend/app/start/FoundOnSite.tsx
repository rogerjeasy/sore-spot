import React from 'react';
import { Box, Button, Inline, LoadingButton, Stack, Text } from '@forge/react';
import { age, plural, wordFor } from '../../../shared/format';
import { READING_SITE, scanLine } from '../../../shared/startWords';
import type { ScanView, StartView } from '../../../shared/views/start';
import { NEXT_STEP } from '../../../shared/words';
import { Loading, Quiet } from '../../components/basics';
import { Disclosure } from '../../components/Disclosure';
import { Recurring } from '../../components/Recurring';
import { Section } from '../../components/Section';
import { Stat, StatRow } from '../../components/Stat';
import { grow, sunken } from '../../components/styles';

interface ScanProps {
  view: StartView;
  busy: boolean;
  onScan: () => void;
}

interface Props extends ScanProps {
  onOpenBoard: () => void;
  onOpenFollowUp: (followUpId: string) => void;
}

/** The counts, drawn only when there is something unfinished to count. */
const Found = ({ scan }: { scan: ScanView }) => (
  <StatRow>
    <Stat
      value={scan.incidentsFound}
      label={`resolved ${wordFor(scan.incidentsFound, 'incident')} with linked work`}
    />
    <Stat
      value={scan.withUnfinished}
      label={`${wordFor(scan.withUnfinished, 'has', 'have')} linked work that is still unfinished`}
    />
    {scan.oldestDays === undefined ? null : (
      <Stat value={age(scan.oldestDays)} label="the age of the oldest unfinished linked work" />
    )}
  </StatRow>
);

const quoted = (names: readonly string[]): string => names.map((name) => `“${name}”`).join(', ');

/** How this site's records are read, in two short lines. */
const marksOf = (view: StartView): string => {
  const { marking } = view;
  const incident = quoted([...marking.incidentTypes, ...marking.incidentLabels]);
  const followUp = quoted([
    ...marking.followUpLabels.slice(0, 1),
    ...marking.followUpTypes.slice(-1),
  ]);
  return `Incidents: ${incident}. Follow-ups: linked work marked ${followUp}. Change this under Rules.`;
};

/** How the site is read, and who may read it again: folded away, it is not the first thing. */
const HowRead = ({ view }: { view: StartView }) => (
  <Disclosure what="how this site is read">
    <Stack space="space.050">
      <Quiet>{marksOf(view)}</Quiet>
      {view.scan.capped ? (
        <Quiet>Only the most recent incidents were read. The limit is set under Rules.</Quiet>
      ) : null}
      {view.canScan ? null : <Quiet>A Jira admin can read the site again.</Quiet>}
    </Stack>
  </Disclosure>
);

const ReadAgain = ({ view, busy, onScan }: ScanProps) =>
  view.canScan ? (
    <LoadingButton isLoading={busy} onClick={onScan}>
      Read the site again
    </LoadingButton>
  ) : null;

/**
 * On a site with nothing found yet: the scan in one line of words, not a row of zeros, so
 * the sample world below can lead.
 */
export const ScanNote = ({ view, busy, onScan }: ScanProps) => {
  const { scan } = view;
  if (scan.status === 'running' || scan.status === 'never')
    return (
      <Stack space="space.050">
        <Loading label={READING_SITE.spinner} />
        <Quiet>{READING_SITE.detail}</Quiet>
      </Stack>
    );
  return (
    <Box xcss={sunken}>
      <Stack space="space.100">
        <Inline space="space.200" alignBlock="center" spread="space-between" shouldWrap>
          <Box xcss={grow}>
            <Text>{scanLine(scan)}</Text>
          </Box>
          <ReadAgain view={view} busy={busy} onScan={onScan} />
        </Inline>
        <HowRead view={view} />
      </Stack>
    </Box>
  );
};

/** The site's own incidents, leading the page once some were found. Nothing here is sample data. */
export const FoundOnSite = ({ view, busy, onScan, onOpenBoard, onOpenFollowUp }: Props) => {
  const { scan } = view;
  const unfinished = scan.withUnfinished > 0;
  const reading = scan.status === 'running' || scan.status === 'never';
  return (
    <Section
      title="What we found on your site"
      lead="From the incidents this site already holds. Nothing here is sample data."
    >
      {reading ? <Loading label={READING_SITE.spinner} /> : null}
      {unfinished ? <Found scan={scan} /> : null}
      {!unfinished && !reading ? <Text>{scanLine(scan)}</Text> : null}
      {unfinished ? <Text>{NEXT_STEP.noCountsYet}</Text> : null}
      {view.recurrence ? (
        <Recurring view={view.recurrence} onOpenFollowUp={onOpenFollowUp} />
      ) : null}
      <Inline space="space.100" shouldWrap>
        {unfinished ? (
          <Button appearance="primary" onClick={onOpenBoard}>
            {`Open ${plural(scan.withUnfinished, 'proposed sore spot')}`}
          </Button>
        ) : null}
        <ReadAgain view={view} busy={busy} onScan={onScan} />
      </Inline>
      <HowRead view={view} />
    </Section>
  );
};
