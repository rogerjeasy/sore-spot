/**
 * The top of "Start here": what Sore Spot does, in the one definition, and, on a site where
 * nothing was found yet, the scan in one line of words.
 */
import React from 'react';
import { Heading, Stack, Text } from '@forge/react';
import { DEFINITION } from '../../../shared/words';

export const Intro = () => (
  <Stack space="space.075">
    <Heading size="medium" as="h2">
      Start here
    </Heading>
    <Text>{DEFINITION}</Text>
  </Stack>
);
