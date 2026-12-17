/**
 * When several pull requests of a work item wait for an answer, an answer or a confirmation
 * says which one it is for. The list comes from the server, which takes only one of them.
 */
import React from 'react';
import { Button, Inline, Stack, Text } from '@forge/react';
import { PULL_REQUEST_CHOICE } from '../../shared/answerWords';
import type { PullRequestOption } from '../../shared/views/card';

export { chosenOf, mustChoose } from '../choosePullRequest';

interface Props {
  pullRequests?: readonly PullRequestOption[];
  chosen?: string;
  onChoose: (pullRequest: string) => void;
}

/** The head commit each waiting pull request is at, short: what an answer or confirmation stands behind. */
export const WaitsAt = ({ heads }: { heads?: Readonly<Record<string, string>> }) =>
  heads && Object.keys(heads).length ? (
    <Stack space="space.025">
      {Object.entries(heads).map(([pullRequest, headSha]) => (
        <Text key={pullRequest}>{PULL_REQUEST_CHOICE.waitsAt(pullRequest, headSha)}</Text>
      ))}
    </Stack>
  ) : null;

export const PullRequestChoice = ({ pullRequests, chosen, onChoose }: Props) =>
  pullRequests && pullRequests.length > 1 ? (
    <Stack space="space.050">
      <Text>{PULL_REQUEST_CHOICE.question}</Text>
      <Inline space="space.050" shouldWrap rowSpace="space.050">
        {pullRequests.map((each) => (
          <Button
            key={each.value}
            spacing="compact"
            isSelected={chosen === each.value}
            onClick={() => onChoose(each.value)}
          >
            {each.label}
          </Button>
        ))}
      </Inline>
    </Stack>
  ) : null;
