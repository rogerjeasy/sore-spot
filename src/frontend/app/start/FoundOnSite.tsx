import React from 'react';
import { Button, Inline, LoadingButton, Stack, Text } from '@forge/react';
import { age, plural, wordFor } from '../../../shared/format';
import { READING_SITE } from '../../../shared/startWords';
import type { ScanView, StartView } from '../../../shared/views/start';
import { EMPTY, NEXT_STEP } from '../../../shared/words';
import { Loading, Quiet } from '../../components/basics';
import { Recurring } from '../../components/Recurring';
import { Section } from '../../components/Section';
import { Stat, StatRow } from '../../components/Stat';

interface Props {
  view: StartView;
  busy: boolean;
  onScan: () => void;
  onOpenBoard: () => void;
  onOpenFollowUp: (followUpId: string) => void;
}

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
    <Stat
      value={scan.oldestDays === undefined ? '–' : age(scan.oldestDays)}
      label="the age of the oldest unfinished linked work"
    />
  </StatRow>
);

/** While the site's incidents are read: what is happening, for how long, and what to do meanwhile. */
const Reading = () => (
  <Stack space="space.050">
    <Loading label={READING_SITE.spinner} />
    <Quiet>{READING_SITE.detail}</Quiet>
  </Stack>
);

/** When the counts are zero, one line says what to do next. */
const NextStep = ({ scan }: { scan: ScanView }) => {
  if (scan.incidentsFound === 0) return <Text>{EMPTY.board}</Text>;
  if (scan.withUnfinished === 0) return <Text>{NEXT_STEP.nothingUnfinished}</Text>;
  return <Text>{NEXT_STEP.noCountsYet}</Text>;
};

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

/** Part one of "Start here": the site's own incidents. Nothing here is sample data. */
export const FoundOnSite = ({ view, busy, onScan, onOpenBoard, onOpenFollowUp }: Props) => {
  const { scan } = view;
  const reading = scan.status === 'running' || scan.status === 'never';
  return (
    <Section
      title="1. What we found on your site"
      lead="Read from the incidents this site already holds. Nothing here is sample data."
    >
      {reading ? <Reading /> : <Found scan={scan} />}
      {scan.status === 'done' ? <NextStep scan={scan} /> : null}
      {scan.status === 'failed' ? <Text>The site could not be read. Try again.</Text> : null}
      {!reading && view.recurrence ? (
        <Recurring view={view.recurrence} onOpenFollowUp={onOpenFollowUp} />
      ) : null}
      {scan.capped ? (
        <Quiet>Only the most recent incidents were read. The limit is set under Rules.</Quiet>
      ) : null}
      <Stack space="space.100">
        <Inline space="space.100" shouldWrap>
          {scan.withUnfinished > 0 ? (
            <Button appearance="primary" onClick={onOpenBoard}>
              {`Open ${plural(scan.withUnfinished, 'proposed sore spot')}`}
            </Button>
          ) : null}
          {view.canScan ? (
            <LoadingButton isLoading={busy} onClick={onScan}>
              Read the site again
            </LoadingButton>
          ) : null}
        </Inline>
        {view.canScan ? null : <Quiet>A Jira admin can read the site again.</Quiet>}
        <Quiet>{marksOf(view)}</Quiet>
      </Stack>
    </Section>
  );
};
