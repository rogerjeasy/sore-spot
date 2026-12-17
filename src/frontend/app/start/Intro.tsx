/** The top of "Start here": the promise, in one heading and one line. */
import React from 'react';
import { Heading, Stack, Strong, Text } from '@forge/react';
import { PROMISE, WORDS_USED } from '../../../shared/words';
import { Disclosure } from '../../components/Disclosure';

export const Intro = () => (
  <Stack space="space.075">
    <Heading size="medium" as="h2">
      Start here
    </Heading>
    <Text size="large">{PROMISE}</Text>
  </Stack>
);

/** Sore spot, follow-up and stopgap, each in one sentence, folded until asked for. */
export const WordsUsed = () => (
  <Disclosure what={WORDS_USED.fold}>
    <Stack space="space.050">
      {WORDS_USED.words.map((each) => (
        <Text key={each.word}>
          <Strong>{`${each.word}:`}</Strong> {each.line}
        </Text>
      ))}
    </Stack>
  </Disclosure>
);
