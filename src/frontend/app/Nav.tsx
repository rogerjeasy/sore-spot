import React from 'react';
import { Box, Button, ButtonGroup, Inline, Text } from '@forge/react';
import { useLocation, useNavigate } from '@forge/react/router';
import { PROMISE } from '../../shared/words';
import { ROUTE } from '../links';

const PAGES = [
  { title: 'Start here', route: ROUTE.start },
  { title: 'Follow-ups', route: ROUTE.board },
  { title: 'Check a change', route: ROUTE.check },
  { title: 'Settings', route: ROUTE.rules },
] as const;

const isCurrent = (pathname: string, route: string): boolean =>
  pathname === route || (route === ROUTE.start && (pathname === '/' || pathname === ''));

const Pages = ({ pathname, onGo }: { pathname: string; onGo: (route: string) => void }) => (
  <ButtonGroup label="Sore Spot pages">
    {PAGES.map((page) => (
      <Button
        key={page.route}
        isSelected={isCurrent(pathname, page.route)}
        onClick={() => onGo(page.route)}
      >
        {page.title}
      </Button>
    ))}
  </ButtonGroup>
);

/**
 * The same four places on every page, and the promise in one quiet line beside them. "Start
 * here" says it as its heading, so it is not said twice there.
 */
export const Nav = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <Box paddingBlockEnd="space.200">
      <Inline spread="space-between" alignBlock="center" shouldWrap rowSpace="space.100">
        <Pages pathname={pathname} onGo={navigate} />
        {isCurrent(pathname, ROUTE.start) ? null : (
          <Text size="small" color="color.text.subtle">
            {PROMISE}
          </Text>
        )}
      </Inline>
    </Box>
  );
};
