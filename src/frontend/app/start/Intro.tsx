/** The top of "Start here": the promise, in one heading and one line. */
import React from 'react';
import { Heading, Stack, Text } from '@forge/react';
import { PROMISE } from '../../../shared/words';

export const Intro = () => (
  <Stack space="space.075">
    <Heading size="medium" as="h2">
      Start here
    </Heading>
    <Text size="large">{PROMISE}</Text>
  </Stack>
);
