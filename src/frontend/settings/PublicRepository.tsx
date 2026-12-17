/**
 * One pairing's "This repository is public". On, the default, the check's comments name only
 * the incident and whom to ask: anyone may read a public repository's pull requests. Off, they
 * carry the cards in full, as a shared sore spot reads on Jira's own screens. Only a pairing for
 * one GitHub repository offers it: one setting cannot speak for many repositories.
 */
import React from 'react';
import { Inline, Label, Toggle } from '@forge/react';
import { Quiet } from '../components/basics';

interface Props {
  id: string;
  isPublic: boolean;
  canEdit: boolean;
  busy: boolean;
  onChange: (isPublic: boolean) => void;
  /** The site-wide secret or a Bitbucket workspace: many repositories, always public. */
  fixed?: boolean;
}

export const PublicRepository = ({ id, isPublic, canEdit, busy, onChange, fixed }: Props) => {
  if (fixed)
    return (
      <Quiet>
        Its pull requests show only the incident and whom to ask: it covers many repositories, and
        some may be public.
      </Quiet>
    );
  const field = `public-${id.replace(/[^A-Za-z0-9-]+/g, '-')}`;
  return (
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <Toggle
        id={field}
        isChecked={isPublic}
        isDisabled={!canEdit || busy}
        onChange={() => onChange(!isPublic)}
      />
      <Label labelFor={field}>This repository is public</Label>
      <Quiet>
        {isPublic
          ? 'Its pull requests show only the incident and whom to ask.'
          : 'Its pull requests show the cards in full.'}
      </Quiet>
    </Inline>
  );
};
