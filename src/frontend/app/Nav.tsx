import React from 'react';
import { Button, ButtonGroup, Inline, Stack, Text } from '@forge/react';
import { useLocation, useNavigate } from '@forge/react/router';
import { DEFINITION } from '../../shared/words';
import { ROUTE } from '../links';

const PAGES = [
  { title: 'Start here', route: ROUTE.start },
  { title: 'The board', route: ROUTE.board },
  { title: 'Check a change', route: ROUTE.check },
  { title: 'Rules', route: ROUTE.rules },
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
 * The same four places on every page, and the one definition under Jira's own title for the
 * app, so nobody has to guess what a sore spot is. "Start here" says it in its own first
 * lines, so it is not said twice there.
 */
export const Nav = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <Stack space="space.100">
      <Inline spread="space-between" alignBlock="center" shouldWrap rowSpace="space.150">
        <Text weight="medium">
          An incident is not over when service is restored. It is over when the follow-up ships.
        </Text>
        <Pages pathname={pathname} onGo={navigate} />
      </Inline>
      {isCurrent(pathname, ROUTE.start) ? null : (
        <Text color="color.text.subtle">{DEFINITION}</Text>
      )}
    </Stack>
  );
};
