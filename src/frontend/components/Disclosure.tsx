/**
 * Secondary explanation, folded away until asked for. The button says in words whether it
 * shows or hides, so the state never rests on the chevron alone.
 */
import React, { useState } from 'react';
import type { ReactNode } from 'react';
import { Button, Inline, Stack } from '@forge/react';

interface Props {
  /** What is folded away, as it reads after "Show" or "Hide": "how this site is read". */
  what: string;
  children: ReactNode;
}

export const Disclosure = ({ what, children }: Props) => {
  const [open, setOpen] = useState(false);
  return (
    <Stack space="space.100">
      <Inline>
        <Button
          appearance="subtle"
          spacing="compact"
          iconAfter={open ? 'chevron-up' : 'chevron-down'}
          onClick={() => setOpen(!open)}
        >
          {`${open ? 'Hide' : 'Show'} ${what}`}
        </Button>
      </Inline>
      {open ? children : null}
    </Stack>
  );
};
