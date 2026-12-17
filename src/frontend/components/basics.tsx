/** Small pieces used on every screen. */
import React from 'react';
import type { ReactNode } from 'react';
import {
  Box,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Tooltip,
  User,
} from '@forge/react';
import type { World } from '../../shared/domain';
import type { PersonRef, WorkItemRef } from '../../shared/views/card';
import { LABEL } from '../../shared/words';
import { grow, labelColumn } from './styles';

/**
 * Real and sample records never mix, and sample ones always say what they are. A screen that
 * knows which sample world it shows may say it more exactly, such as "Public record, replayed".
 */
export const SampleTag = ({ world, label }: { world: World; label?: string }) =>
  world === 'sample' ? <Lozenge appearance="new">{label ?? LABEL.sampleData}</Lozenge> : null;

/** A work item, as a link to it in Jira. */
export const WorkItemLink = ({
  item,
  withTitle = false,
}: {
  item: WorkItemRef;
  withTitle?: boolean;
}) => (
  <Link href={`/browse/${item.key}`} openNewTab>
    {withTitle && item.title ? `${item.key}  ${item.title}` : item.key}
  </Link>
);

export const Person = ({
  person,
  fallback = LABEL.noOwner,
}: {
  person?: PersonRef;
  fallback?: string;
}) => {
  if (person?.name) return <Text>{person.name}</Text>;
  if (person?.accountId) return <User accountId={person.accountId} />;
  return <Text color="color.text.subtlest">{fallback}</Text>;
};

interface RowProps {
  label: string;
  children: ReactNode;
  narrow?: boolean;
  /** What the label's word means, on hover: a product word defined where it appears. */
  tip?: string;
}

const Tipped = ({ tip, children }: { tip?: string; children: ReactNode }) =>
  tip ? <Tooltip content={tip}>{children}</Tooltip> : <>{children}</>;

/**
 * One labelled row of a card or a panel: the label on the left, the facts on the right. At
 * the panel's width the label sits above the facts, so the facts keep the whole width.
 */
export const Row = ({ label, children, narrow = false, tip }: RowProps) =>
  narrow ? (
    <Stack space="space.025">
      <Tipped tip={tip}>
        <Text size="small" weight="semibold" color="color.text.subtle">
          {label}
        </Text>
      </Tipped>
      <Stack space="space.050">{children}</Stack>
    </Stack>
  ) : (
    <Inline space="space.150" alignBlock="start">
      <Box xcss={labelColumn}>
        <Tipped tip={tip}>
          <Text weight="semibold" color="color.text.subtle">
            {label}
          </Text>
        </Tipped>
      </Box>
      <Box xcss={grow}>
        <Stack space="space.050">{children}</Stack>
      </Box>
    </Inline>
  );

export const Quiet = ({ children }: { children: ReactNode }) => (
  <Text color="color.text.subtlest" size="small">
    {children}
  </Text>
);

/**
 * Small text inside a sunken (grey) box: the normal text colour, since grey on grey is too
 * faint to read.
 */
export const SunkenNote = ({ children }: { children: ReactNode }) => (
  <Text color="color.text" size="small">
    {children}
  </Text>
);

export const Loading = ({ label = 'Reading' }: { label?: string }) => (
  <Inline space="space.100" alignBlock="center">
    <Spinner size="small" label={label} />
    <Quiet>{`${label}…`}</Quiet>
  </Inline>
);

/** A failure is said plainly. It is never drawn as a clear result. */
export const Problem = ({ message }: { message?: string }) =>
  message ? (
    <SectionMessage appearance="warning">
      <Text>{message}</Text>
    </SectionMessage>
  ) : null;

export const Notice = ({ children, title }: { children: ReactNode; title?: string }) => (
  <SectionMessage appearance="information" title={title}>
    {children}
  </SectionMessage>
);

/** An empty list says what would fill it. */
export const EmptyLine = ({ children }: { children: ReactNode }) => (
  <Box paddingBlock="space.200">
    <Text color="color.text.subtle">{children}</Text>
  </Box>
);
