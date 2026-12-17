import React from 'react';
import type { ReactNode } from 'react';
import { Box, Stack, Tab, TabList, TabPanel, Tabs, Text } from '@forge/react';
import { useLocation, useNavigate } from '@forge/react/router';
import { PROMISE } from '../../shared/words';
import { PAGES, ROUTE, tabOf } from '../links';

/**
 * The same four places on every page, as tabs, and on Start here the promise in one quiet line
 * under them. The page itself is the selected tab's panel.
 */
export const Nav = ({ children }: { children: ReactNode }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const selected = tabOf(pathname);
  return (
    <Tabs
      id="sore-spot-pages"
      selected={selected}
      onChange={(index) => navigate(PAGES[index]?.route ?? ROUTE.start)}
    >
      <TabList>
        {PAGES.map((page) => (
          <Tab key={page.route}>{page.title}</Tab>
        ))}
      </TabList>
      {PAGES.map((page, index) => (
        <TabPanel key={page.route}>
          {index === selected ? (
            <Box paddingBlockStart="space.200">
              <Stack space="space.300">
                {index === 0 ? (
                  <Text size="small" color="color.text.subtle">
                    {PROMISE}
                  </Text>
                ) : null}
                {children}
              </Stack>
            </Box>
          ) : (
            <Box />
          )}
        </TabPanel>
      ))}
    </Tabs>
  );
};
