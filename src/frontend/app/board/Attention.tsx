/**
 * "Needs a look": what the board asks someone to check, none of it urgent. Noisy sore spots
 * whose footprint may reach too far, files no change has met for a long time, and changes
 * in Jira that failed and wait for the daily retry.
 */
import React from 'react';
import { Box, Heading, Stack, Text } from '@forge/react';
import { formatDate, plural, wordFor } from '../../../shared/format';
import type {
  AttentionView,
  NoisyItem,
  PendingEffectItem,
  StaleFilesItem,
} from '../../../shared/views/board';
import { EMAIL_OFF, triesLine } from '../../../shared/jiraErrorWords';
import { SENTENCE } from '../../../shared/words';
import { Quiet, SunkenNote } from '../../components/basics';
import { sunken } from '../../components/styles';
import { Table } from '../../components/Table';
import { IncidentCell, OpenCell, row } from './cells';

interface PartProps<T> {
  title: string;
  rule: string;
  items: T[];
  children: React.ReactNode;
}

function Part<T>({ title, rule, items, children }: PartProps<T>) {
  if (items.length === 0) return null;
  return (
    <Box xcss={sunken}>
      <Stack space="space.100">
        <Heading size="xsmall" as="h3">{`${title} (${items.length})`}</Heading>
        <SunkenNote>{rule}</SunkenNote>
        {children}
      </Stack>
    </Box>
  );
}

type OnOpen = { onOpen: (soreSpotId: string) => void };

const NoisyTable = ({ items, onOpen }: { items: NoisyItem[] } & OnOpen) => (
  <Table
    columns={['Sore spot', 'Changes in 30 days', '']}
    rows={items.map((item) =>
      row(
        item.soreSpot.soreSpotId,
        <IncidentCell item={item.soreSpot} />,
        <Text>{`${plural(item.touches, 'change')}, every one "not affected"`}</Text>,
        <OpenCell item={item.soreSpot} action="Trim its files" onOpen={onOpen} />,
      ),
    )}
    empty=""
  />
);

const StaleTable = ({ items, onOpen }: { items: StaleFilesItem[] } & OnOpen) => (
  <Table
    columns={['Sore spot', 'Files nobody has met', '']}
    rows={items.map((item) =>
      row(
        item.soreSpot.soreSpotId,
        <IncidentCell item={item.soreSpot} />,
        <Stack space="space.025">
          {item.paths.map((path) => (
            <Text key={path}>{path}</Text>
          ))}
        </Stack>,
        <OpenCell item={item.soreSpot} action="Check the paths" onOpen={onOpen} />,
      ),
    )}
    empty=""
  />
);

const PendingTable = ({ items }: { items: PendingEffectItem[] }) => (
  <Table
    columns={['Change in Jira', 'Work item', 'Tries', 'Since', 'Last error']}
    rows={items.map((item) =>
      row(
        item.id,
        <Text>{item.what}</Text>,
        <Text>{item.workItemKey ?? '–'}</Text>,
        <Text>{triesLine(item.attempts, item.givenUp)}</Text>,
        <Text>{formatDate(item.since)}</Text>,
        <Quiet>{item.lastError ?? '–'}</Quiet>,
      ),
    )}
    empty=""
  />
);

export const attentionCount = (view: AttentionView): number =>
  view.noisy.length +
  view.staleFiles.length +
  view.pending.length +
  view.pendingHidden +
  (view.emailOff ? 1 : 0);

export const Attention = ({ view, onOpen }: { view: AttentionView } & OnOpen) =>
  attentionCount(view) === 0 ? (
    <Quiet>{SENTENCE.nothingNeedsALook}</Quiet>
  ) : (
    <Stack space="space.200">
      <Part title="Noisy sore spots" rule={SENTENCE.noisyRule} items={view.noisy}>
        <NoisyTable items={view.noisy} onOpen={onOpen} />
      </Part>
      <Part title="Files nobody has met" rule={SENTENCE.staleRule} items={view.staleFiles}>
        <StaleTable items={view.staleFiles} onOpen={onOpen} />
      </Part>
      <Part title="Changes in Jira still pending" rule={SENTENCE.pendingRule} items={view.pending}>
        <PendingTable items={view.pending} />
      </Part>
      {view.emailOff ? (
        <Box xcss={sunken}>
          <Stack space="space.100">
            <Heading size="xsmall" as="h3">
              {EMAIL_OFF.title}
            </Heading>
            <SunkenNote>{EMAIL_OFF.line}</SunkenNote>
          </Stack>
        </Box>
      ) : null}
      {view.pendingHidden > 0 ? (
        <Quiet>{`${plural(view.pendingHidden, 'change')} in Jira ${wordFor(view.pendingHidden, 'is', 'are')} not yet written. A Jira admin can see which.`}</Quiet>
      ) : null}
    </Stack>
  );
