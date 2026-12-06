import React from 'react';
import { Button, Inline, LoadingButton, Stack, Text } from '@forge/react';
import { days, plural, wordFor } from '../../../shared/format';
import type { ScanView, StartView } from '../../../shared/views/start';
import { EMPTY } from '../../../shared/words';
import { Loading, Quiet } from '../../components/basics';
import { Section } from '../../components/Section';
import { Stat, StatRow } from '../../components/Stat';

interface Props {
  view: StartView;
  busy: boolean;
  onScan: () => void;
  onOpenBoard: () => void;
}

const Found = ({ scan }: { scan: ScanView }) => (
  <StatRow>
    <Stat
      value={scan.incidentsFound}
      label={`resolved ${wordFor(scan.incidentsFound, 'incident')} on this site`}
    />
    <Stat
      value={scan.withUnfinished}
      label={`${wordFor(scan.withUnfinished, 'has', 'have')} linked work that is still unfinished`}
    />
    <Stat
      value={scan.oldestDays === undefined ? '–' : days(scan.oldestDays)}
      label="the age of the oldest unfinished linked work"
    />
  </StatRow>
);

const marksOf = (view: StartView): string => {
  const { marking } = view;
  const incident = [
    ...marking.incidentTypes.map((type) => `the work type “${type}”`),
    ...marking.incidentLabels.map((label) => `the label “${label}”`),
  ];
  const problem = marking.followUpTypes.length
    ? ` or is a ${marking.followUpTypes[marking.followUpTypes.length - 1]}`
    : '';
  return `Sore Spot reads an incident from ${incident.join(' or ')}. A linked work item is a follow-up when it carries the label “${marking.followUpLabels[0] ?? 'follow-up'}”${problem}, and the fix when it carries “${marking.fixLabels[0] ?? 'incident-fix'}”. A Jira admin can change this under Rules.`;
};

/** Part one of "Start here": the site's own incidents. Nothing here is sample data. */
export const FoundOnSite = ({ view, busy, onScan, onOpenBoard }: Props) => {
  const { scan } = view;
  const reading = scan.status === 'running' || scan.status === 'never';
  return (
    <Section
      title="1. What we found on your site"
      lead="Read from the incidents this site already holds. Nothing here is sample data."
    >
      {reading ? <Loading label="Reading this site’s incidents" /> : <Found scan={scan} />}
      {scan.status === 'done' && scan.incidentsFound === 0 ? <Text>{EMPTY.board}</Text> : null}
      {scan.status === 'failed' ? <Text>The site could not be read. Try again.</Text> : null}
      {scan.capped ? (
        <Quiet>Only the most recent incidents were read. The limit is set under Rules.</Quiet>
      ) : null}
      <Stack space="space.100">
        <Inline space="space.100" shouldWrap>
          <Button appearance="primary" isDisabled={scan.incidentsFound === 0} onClick={onOpenBoard}>
            {`Open ${plural(scan.withUnfinished, 'proposed sore spot')}`}
          </Button>
          <LoadingButton isLoading={busy} onClick={onScan}>
            Read the site again
          </LoadingButton>
        </Inline>
        <Quiet>{marksOf(view)}</Quiet>
      </Stack>
    </Section>
  );
};
