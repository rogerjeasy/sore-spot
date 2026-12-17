/**
 * The chain on the review page: the pull requests and deployments the Teamwork Graph links
 * to the fix and each follow-up, read as the viewer, or Sore Spot's dated copy.
 */
import React, { useEffect } from 'react';
import { Heading, Inline, Lozenge, Stack, Text } from '@forge/react';
import { formatDate } from '../../../shared/format';
import type {
  ChainDeployment,
  ChainItem,
  ChainPullRequest,
  ChainView,
} from '../../../shared/views/chain';
import { nothingLinkedLine } from '../../../shared/reviewWords';
import { call } from '../../api';
import { Loading, Problem, Quiet, WorkItemLink } from '../../components/basics';
import { useLoad } from '../../hooks/useLoad';

const ROLE = { fix: 'The fix', follow_up: 'Follow-up' } as const;

const prLine = (pr: ChainPullRequest): string =>
  `${pr.id ? `${pr.id} ` : ''}${pr.title} · ${pr.status}`;

const deploymentLine = (deployment: ChainDeployment): string =>
  [
    deployment.name,
    deployment.environment || deployment.environmentType,
    deployment.state.replace('_', ' '),
    deployment.at ? formatDate(deployment.at) : '',
  ]
    .filter(Boolean)
    .join(' · ');

const Item = ({ item }: { item: ChainItem }) => (
  <Stack space="space.050">
    <Inline space="space.075" alignBlock="baseline">
      <Lozenge>{ROLE[item.role]}</Lozenge>
      <WorkItemLink item={item.workItem} withTitle />
    </Inline>
    {item.pullRequests.map((pr) => (
      <Text key={`${pr.id ?? ''}${pr.title}`}>{`Pull request: ${prLine(pr)}`}</Text>
    ))}
    {item.deployments.map((deployment) => (
      <Text
        key={`${deployment.name}${deployment.at ?? ''}`}
      >{`Deployment: ${deploymentLine(deployment)}`}</Text>
    ))}
  </Stack>
);

const isLinked = (item: ChainItem): boolean =>
  item.pullRequests.length + item.deployments.length > 0;

/** The items with something linked, each in full; the rest named together in one line. */
const Items = ({ items }: { items: readonly ChainItem[] }) => {
  const empty = items
    .filter((item) => !isLinked(item))
    .map((item) => ({ key: item.workItem.key, role: item.role }));
  return (
    <>
      {items.filter(isLinked).map((item) => (
        <Item key={item.workItem.id} item={item} />
      ))}
      {empty.length ? <Quiet>{nothingLinkedLine(empty)}</Quiet> : null}
    </>
  );
};

const sourceLine = (view: ChainView): string =>
  view.source === 'graph'
    ? 'Read from the Teamwork Graph just now, as you. Sore Spot keeps a copy, because the graph forgets.'
    : view.readAt
      ? `Sore Spot’s copy, from ${formatDate(view.readAt)}.`
      : '';

/** Change records in Jira Service Management, linked through "Deployments", read as you. */
const ChangeRecords = ({ lines }: { lines: readonly string[] }) =>
  lines.length > 0 ? (
    <Stack space="space.050">
      <Text weight="semibold">Change records, read just now as you</Text>
      {lines.map((line) => (
        <Text key={line}>{line}</Text>
      ))}
      <Quiet>
        Only a finished change to Production counts as deployed. Done in Jira is not healed.
      </Quiet>
    </Stack>
  ) : null;

interface Props {
  soreSpotId: string;
  /** The reading recorded new evidence: the sore spot may have changed state. */
  onEvidence: () => void;
}

/** What the reading recorded: graph evidence (E2), and change-record evidence or places (E5). */
const recordedBy = (data: ChainView | undefined) => ({
  found: data?.evidenceFor.length ?? 0,
  noted: data?.changeRecordsNoted ?? 0,
});

export const Chain = ({ soreSpotId, onEvidence }: Props) => {
  const { data, error, loading } = useLoad(() => call('getChain', { soreSpotId }), soreSpotId);
  const { found, noted } = recordedBy(data);
  useEffect(() => {
    if (found > 0 || noted > 0) onEvidence();
  }, [found, noted]);
  return (
    <Stack space="space.100">
      <Heading size="xsmall" as="h3">
        The chain: pull requests and deployments
      </Heading>
      {loading && !data ? <Loading label="Reading the Teamwork Graph" /> : null}
      <Problem message={error} />
      {data ? <Quiet>{[sourceLine(data), data.note ?? ''].filter(Boolean).join(' ')}</Quiet> : null}
      {found ? (
        <Text>{`This reading showed ${data?.evidenceFor.join(', ')} in production. That is evidence, and the sore spot was evaluated again.`}</Text>
      ) : null}
      {data ? <Items items={data.items} /> : null}
      <ChangeRecords lines={data?.changeRecords ?? []} />
    </Stack>
  );
};
