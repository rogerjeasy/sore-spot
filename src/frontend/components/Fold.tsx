/**
 * A section folded to its title and one line, opened on request. Everything a first-time
 * visitor does not need sits in one of these, so a default screen stays short.
 */
import React, { useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Heading, Icon, Inline, Pressable, Stack, Text } from '@forge/react';
import { foldHeader, grow, surface } from './styles';

interface Props {
  title: string;
  /** One line under the title, shown folded or not. */
  summary?: string;
  /** A lozenge or a count beside the title. */
  aside?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}

export const Fold = ({ title, summary, aside, defaultOpen = false, children }: Props) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Box xcss={surface}>
      <Stack space="space.200">
        <Pressable xcss={foldHeader} onClick={() => setOpen(!open)}>
          <Inline space="space.150" alignBlock="center" spread="space-between">
            <Box xcss={grow}>
              <Stack space="space.025">
                <Inline space="space.100" alignBlock="center" shouldWrap>
                  <Heading size="xsmall" as="h3">
                    {title}
                  </Heading>
                  {aside}
                </Inline>
                {summary ? (
                  <Text size="small" color="color.text.subtle">
                    {summary}
                  </Text>
                ) : null}
              </Stack>
            </Box>
            <Inline space="space.050" alignBlock="center">
              <Text size="small" color="color.text.subtle">
                {open ? 'Hide' : 'Show'}
              </Text>
              <Icon
                glyph={open ? 'chevron-up' : 'chevron-down'}
                label=""
                size="small"
                color="color.icon.subtle"
              />
            </Inline>
          </Inline>
        </Pressable>
        {open ? children : null}
      </Stack>
    </Box>
  );
};
