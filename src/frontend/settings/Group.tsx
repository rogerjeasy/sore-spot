/** The parts the settings page is made of: a titled group, and what every group is given. */
import React from 'react';
import { Heading, Stack } from '@forge/react';
import type { TeamSettings } from '../../shared/settings';
import type { SettingsView } from '../../shared/views/settings';

export type Change = (changes: Partial<TeamSettings>) => void;
export interface PartProps {
  view: SettingsView;
  team: TeamSettings;
  isDisabled: boolean;
  change: Change;
}

export const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <Stack space="space.150">
    <Heading size="xsmall" as="h3">
      {title}
    </Heading>
    {children}
  </Stack>
);
