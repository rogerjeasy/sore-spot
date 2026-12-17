/**
 * Every proposed file waiting for this person, from every incident they may edit, in one
 * place: the incident, its follow-ups, the files and where each came from, and the card's
 * words. They approve all of them, or one incident's, here; turning a single file down is
 * done in that incident's review.
 */
import React, { useState } from 'react';
import { Box, Button, Inline, LoadingButton, Lozenge, Stack, Text } from '@forge/react';
import { useNavigate } from '@forge/react/router';
import { formatDate, incidentDate } from '../../../shared/format';
import { PROPOSALS, sourceLine } from '../../../shared/proposalWords';
import type { ProposalItem } from '../../../shared/views/proposals';
import { call } from '../../api';
import {
  EmptyLine,
  Loading,
  Problem,
  Quiet,
  SunkenNote,
  WorkItemLink,
} from '../../components/basics';
import { Section } from '../../components/Section';
import { sunken } from '../../components/styles';
import { useLoad } from '../../hooks/useLoad';
import { useRun } from '../../hooks/useRun';
import { ROUTE } from '../../links';

const approvalOf = (item: ProposalItem) => ({
  soreSpotId: item.soreSpotId,
  entryIds: item.files.map((file) => file.id),
});

const Words = ({ item }: { item: ProposalItem }) => {
  if (!item.words) return <SunkenNote>{PROPOSALS.wordsNone}</SunkenNote>;
  return (
    <Stack space="space.025">
      <Text weight="semibold">
        {item.words.approved ? PROPOSALS.wordsApproved : PROPOSALS.wordsDrafted}
      </Text>
      <Text>{item.words.whatHappened}</Text>
      {item.words.watchFor ? <SunkenNote>{`Watch for: ${item.words.watchFor}`}</SunkenNote> : null}
    </Stack>
  );
};

interface ItemProps {
  item: ProposalItem;
  busy: boolean;
  onApprove: (item: ProposalItem) => void;
  onReview: (soreSpotId: string) => void;
}

const Proposal = ({ item, busy, onApprove, onReview }: ItemProps) => (
  <Box xcss={sunken}>
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <WorkItemLink item={item.incident} withTitle />
        <SunkenNote>{incidentDate(item.incident)}</SunkenNote>
        {item.yours ? <Lozenge appearance="new">{PROPOSALS.yours}</Lozenge> : null}
      </Inline>
      {item.followUps.length ? (
        <Text>{PROPOSALS.followUps(item.followUps.map((followUp) => followUp.key))}</Text>
      ) : item.hiddenFollowUps ? null : (
        <Text>{PROPOSALS.noFollowUp}</Text>
      )}
      {item.hiddenFollowUps ? (
        <SunkenNote>{PROPOSALS.hiddenFollowUps(item.hiddenFollowUps)}</SunkenNote>
      ) : null}
      <Stack space="space.025">
        {item.files.map((file) => (
          <Inline key={file.id} space="space.100" alignBlock="baseline" shouldWrap>
            <Text weight="semibold">{file.path}</Text>
            <SunkenNote>{`${sourceLine(file)}, ${formatDate(file.addedAt)}`}</SunkenNote>
          </Inline>
        ))}
      </Stack>
      <Words item={item} />
      <Inline space="space.100" shouldWrap>
        <LoadingButton isLoading={busy} onClick={() => onApprove(item)}>
          {PROPOSALS.approveOne(item.incident.key)}
        </LoadingButton>
        <Button appearance="subtle" onClick={() => onReview(item.soreSpotId)}>
          {PROPOSALS.openReview(item.incident.key)}
        </Button>
      </Inline>
    </Stack>
  </Box>
);

export const ProposalsPage = () => {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(() => call('getProposals'));
  const { busy, error: failed, run } = useRun();
  const [said, setSaid] = useState<string>();
  const approve = (items: readonly ProposalItem[]) =>
    void run(async () => {
      const done = await call('approveProposals', { approvals: items.map(approvalOf) });
      setSaid(done.message);
      await reload();
    });
  if (loading && !data) return <Loading label="Reading the files waiting for you" />;
  if (!data) return <Problem message={error} />;
  const { items } = data;
  return (
    <Section
      title={PROPOSALS.title}
      lead={PROPOSALS.lead}
      aside={
        items.length > 1 ? (
          <LoadingButton appearance="primary" isLoading={busy} onClick={() => approve(items)}>
            {PROPOSALS.approveAll(items.length)}
          </LoadingButton>
        ) : undefined
      }
    >
      <Problem message={failed ?? error} />
      {said ? <Text>{said}</Text> : null}
      {items.length === 0 ? <EmptyLine>{PROPOSALS.empty}</EmptyLine> : null}
      {items.map((item) => (
        <Proposal
          key={item.soreSpotId}
          item={item}
          busy={busy}
          onApprove={(one) => approve([one])}
          onReview={(soreSpotId) => navigate(ROUTE.review(soreSpotId))}
        />
      ))}
      {data.notChecked > 0 ? <Quiet>{PROPOSALS.notChecked(data.notChecked)}</Quiet> : null}
    </Section>
  );
};
