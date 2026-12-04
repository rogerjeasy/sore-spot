import React from 'react';
import { Button, ButtonGroup, Heading, Inline, Stack, Text } from '@forge/react';
import { useLocation, useNavigate } from '@forge/react/router';
import { PRODUCT_NAME } from '../../shared/words';
import { ROUTE } from '../links';

const PAGES = [
  { title: 'Start here', route: ROUTE.start },
  { title: 'The board', route: ROUTE.board },
  { title: 'Check a change', route: ROUTE.check },
  { title: 'Rules', route: ROUTE.rules },
] as const;

const isCurrent = (pathname: string, route: string): boolean =>
  pathname === route || (route === ROUTE.start && (pathname === '/' || pathname === ''));

/** The same four places on every page, so nobody has to find their way back. */
export const Nav = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <Inline spread="space-between" alignBlock="center" shouldWrap rowSpace="space.150">
      <Stack space="space.050">
        <Heading size="large" as="h1">
          {PRODUCT_NAME}
        </Heading>
        <Text color="color.text.subtle">
          An incident is not over when service is restored. It is over when the follow-up ships.
        </Text>
      </Stack>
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
