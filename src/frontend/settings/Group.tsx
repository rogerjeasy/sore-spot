/** The parts the settings page is made of: a titled group, and what every group is given. */
import React from 'react';
import { Stack } from '@forge/react';
import { Fold } from '../components/Fold';
import type { TeamSettings } from '../../shared/settings';
import type { SettingsView } from '../../shared/views/settings';

export type Change = (changes: Partial<TeamSettings>) => void;
export interface PartProps {
  view: SettingsView;
  team: TeamSettings;
  isDisabled: boolean;
  change: Change;
}

/** A group of rules, folded to its title and one line until someone opens it. */
export const Group = ({
  title,
  summary,
  defaultOpen,
  children,
}: {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) => (
  <Fold title={title} summary={summary} defaultOpen={defaultOpen}>
    <Stack space="space.150">{children}</Stack>
  </Fold>
);
