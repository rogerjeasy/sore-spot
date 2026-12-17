/** The six words every screen uses, each in one plain sentence, under "More". */
import React from 'react';
import { Stack, Strong, Text } from '@forge/react';
import { WORDS_USED } from '../../../shared/wordsUsed';

export const WordsUsed = () => (
  <Stack space="space.050">
    {WORDS_USED.words.map((each) => (
      <Text key={each.word}>
        <Strong>{`${each.word}:`}</Strong> {each.line}
      </Text>
    ))}
  </Stack>
);
