import React from 'react';
import { Inline, Stack, Text } from '@forge/react';
import { formatDate } from '../../../shared/format';
import type { HistoryEntry } from '../../../shared/views/review';
import { Quiet } from '../../components/basics';
import { Mark } from '../../components/Mark';

const Entry = ({ entry }: { entry: HistoryEntry }) => (
  <Stack space="space.025">
    <Inline space="space.100" alignBlock="baseline" shouldWrap>
      <Text color="color.text.subtle">{formatDate(entry.at)}</Text>
      {entry.state ? <Mark state={entry.state} /> : null}
      <Text weight="medium">{entry.title}</Text>
      {entry.by?.name ? <Quiet>{`by ${entry.by.name}`}</Quiet> : null}
    </Inline>
    {entry.lines.map((line) => (
      <Quiet key={line}>{line}</Quiet>
    ))}
  </Stack>
);

/** Every change of state with what the rule saw, and every decision with its name. */
export const History = ({ entries }: { entries: HistoryEntry[] }) => (
  <Stack space="space.150">
    {entries.map((entry, index) => (
      <Entry key={`${entry.at}-${index}`} entry={entry} />
    ))}
  </Stack>
);
