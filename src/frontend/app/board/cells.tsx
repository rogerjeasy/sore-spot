/** Table cells shared by the board's lists. Hook-free, so they can live inside a table. */
import React from 'react';
import { Button, Inline, Lozenge, Stack, Text } from '@forge/react';
import { incidentTitle, plural } from '../../../shared/format';
import type { ReviewListItem } from '../../../shared/views/review';
import { Quiet, WorkItemLink } from '../../components/basics';
import type { TableRow } from '../../components/Table';

export const row = (key: string, ...cells: React.ReactNode[]): TableRow => ({ key, cells });

export const NOT_SHOWN = '–';

/** A sore spot the viewer may read links to its incident. One they may not says whom to ask. */
export const IncidentCell = ({ item }: { item: ReviewListItem }) =>
  item.restricted ? (
    <Stack space="space.025">
      <Text>{item.incident.title}</Text>
      <Quiet>{`Only people who may see the incident can read this. Ask ${item.team}.`}</Quiet>
    </Stack>
  ) : (
    <Stack space="space.025">
      <WorkItemLink item={{ ...item.incident, title: incidentTitle(item.incident) }} withTitle />
      {item.reportedFiles ? (
        <Inline>
          <Lozenge appearance="new">{`${plural(item.reportedFiles, 'reported file')} to approve`}</Lozenge>
        </Inline>
      ) : null}
    </Stack>
  );

export interface OpenProps {
  item: ReviewListItem;
  action: string;
  onOpen: (soreSpotId: string) => void;
}

export const OpenCell = ({ item, action, onOpen }: OpenProps) =>
  item.restricted ? null : (
    <Button spacing="compact" appearance="subtle" onClick={() => onOpen(item.soreSpotId)}>
      {action}
    </Button>
  );
