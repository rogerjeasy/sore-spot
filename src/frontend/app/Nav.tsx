import React from 'react';
import { Button, ButtonGroup, Inline, Text } from '@forge/react';
import { useLocation, useNavigate } from '@forge/react/router';
import { ROUTE } from '../links';

const PAGES = [
  { title: 'Start here', route: ROUTE.start },
  { title: 'The board', route: ROUTE.board },
  { title: 'Check a change', route: ROUTE.check },
  { title: 'Rules', route: ROUTE.rules },
] as const;

const isCurrent = (pathname: string, route: string): boolean =>
  pathname === route || (route === ROUTE.start && (pathname === '/' || pathname === ''));

/** The same four places on every page. Jira already shows the app's name above it. */
export const Nav = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <Inline spread="space-between" alignBlock="center" shouldWrap rowSpace="space.150">
      <Text color="color.text.subtle">
        An incident is not over when service is restored. It is over when the follow-up ships.
      </Text>
      <ButtonGroup label="Sore Spot pages">
        {PAGES.map((page) => (
          <Button
            key={page.route}
            isSelected={isCurrent(pathname, page.route)}
            onClick={() => navigate(page.route)}
          >
            {page.title}
          </Button>
        ))}
      </ButtonGroup>
    </Inline>
  );
};
