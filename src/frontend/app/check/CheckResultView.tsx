import React from 'react';
import { Box, CodeBlock, Heading, Inline, Lozenge, Stack, Text } from '@forge/react';
import type { CheckScreenResult } from '../../../shared/api';
import { plural } from '../../../shared/format';
import { HEALED, healedNoteLine } from '../../../shared/healingWords';
import type { CheckResult } from '../../../shared/views/card';
import { EMPTY, OUTCOME_WORD, SENTENCE } from '../../../shared/words';
import { Quiet } from '../../components/basics';
import { FullCard } from '../../components/card/Card';
import { half, sunken } from '../../components/styles';

interface Props {
  result: CheckScreenResult;
  onChanged: () => void;
  onOpenReview: (soreSpotId: string) => void;
}

/** The same colours as the panel's verdict: open red, waiting yellow, nothing grey. */
const OUTCOME_APPEARANCE = {
  nothing: 'default',
  note: 'default',
  answer_needed: 'removed',
  waiting: 'moved',
  cure: 'removed',
  hands_off: 'removed',
} as const satisfies Record<CheckResult['outcome'], string>;

const Outcome = ({ check }: { check: CheckResult }) => (
  <Inline space="space.100" alignBlock="center" shouldWrap>
    <Lozenge
      appearance={OUTCOME_APPEARANCE[check.outcome]}
      isBold={check.outcome === 'answer_needed'}
    >
      {OUTCOME_WORD[check.outcome]}
    </Lozenge>
    {check.workItem ? <Text>{`${check.workItem.key}  ${check.workItem.title}`}</Text> : null}
    {check.waitingFor ? <Text>{`Waiting for ${check.waitingFor.key}`}</Text> : null}
  </Inline>
);

const Notes = ({ check }: { check: CheckResult }) => (
  <Stack space="space.050">
    {check.outcome === 'cure' ? (
      <Text>This work item is the follow-up itself. When it is deployed, the sore spot heals.</Text>
    ) : null}
    {check.moreCount > 0 ? (
      <Quiet>{`${plural(check.moreCount, 'more sore spot')} matched and are not shown.`}</Quiet>
    ) : null}
    {check.matchedByPathOnly ? <Quiet>{SENTENCE.pathOnly}</Quiet> : null}
    {check.ambiguousRepository ? <Quiet>{SENTENCE.ambiguousRepository}</Quiet> : null}
    {check.rehearsal ? <Quiet>{SENTENCE.rehearsal}</Quiet> : null}
    {!check.rehearsal && check.cards.length > 0 ? (
      <Quiet>{SENTENCE.countedDisclosure}</Quiet>
    ) : null}
  </Stack>
);

const WhatYouSee = ({ result, onChanged, onOpenReview }: Props) => {
  const check = result.you;
  return (
    <Stack space="space.150">
      <Heading size="xsmall" as="h3">
        What you see
      </Heading>
      <Outcome check={check} />
      {check.cards.length === 0 ? (
        <Text>{check.healed ? HEALED.nothingOpen : EMPTY.check}</Text>
      ) : null}
      {check.cards.map((card) => (
        <FullCard
          key={card.soreSpotId}
          card={card}
          workItemKey={check.workItem?.key}
          onChanged={onChanged}
          onOpenReview={onOpenReview}
          pullRequests={check.pullRequestChoices}
          heads={check.waitingHeads}
          tokens={check.waitingTokens}
        />
      ))}
      {check.healed?.map((note) => (
        <Text key={note.soreSpotId}>{healedNoteLine(note)}</Text>
      ))}
      <Notes check={check} />
    </Stack>
  );
};

/** Word for word what a coding agent receives for the same files. No agent is running here. */
const WhatAnAgentReceives = ({ text }: { text: string }) => (
  <Stack space="space.150">
    <Heading size="xsmall" as="h3">
      What an agent receives
    </Heading>
    <Box xcss={sunken}>
      <CodeBlock text={text} language="text" showLineNumbers={false} shouldWrapLongLines />
    </Box>
    <Quiet>{SENTENCE.noAgentRunning}</Quiet>
  </Stack>
);

/** One check, shown twice: as a person sees it, and as an agent is told. */
export const CheckResultView = (props: Props) => (
  <Inline space="space.300" alignBlock="start" shouldWrap rowSpace="space.300">
    <Box xcss={half}>
      <WhatYouSee {...props} />
    </Box>
    <Box xcss={half}>
      <WhatAnAgentReceives text={props.result.agent} />
    </Box>
  </Inline>
);
