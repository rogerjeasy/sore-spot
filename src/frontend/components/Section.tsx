import React from 'react';
import type { ReactNode } from 'react';
import { Box, Heading, Inline, Stack, Text } from '@forge/react';
import { section } from './styles';

interface Props {
  /** Left out where the tab above already names the page. */
  title?: string;
  /** One line under the title that says what this part is for. */
  lead?: string;
  aside?: ReactNode;
  children: ReactNode;
}

/**
 * One part of a page: a heading, a line that explains it, and its content. It takes the page's
 * full width, whatever is inside it, so every tab's card lines up.
 */
export const Section = ({ title, lead, aside, children }: Props) => (
  <Box xcss={section}>
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="start" shouldWrap>
        <Stack space="space.050">
          {title ? (
            <Heading size="small" as="h2">
              {title}
            </Heading>
          ) : null}
          {lead ? <Text color="color.text.subtle">{lead}</Text> : null}
        </Stack>
        {aside}
      </Inline>
      {children}
    </Stack>
  </Box>
);
