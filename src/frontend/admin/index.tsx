import React from 'react';
import ForgeReconciler, { Box, Stack, Text } from '@forge/react';
import { DEFINITION } from '../../shared/words';
import { pagePadding } from '../components/styles';
import { useViewerClock } from '../hooks/useViewerClock';
import { SettingsPage } from '../settings/SettingsPage';

const Admin = () => {
  useViewerClock();
  return (
    <Box xcss={pagePadding}>
      <Stack space="space.300">
        <Text color="color.text.subtle">{DEFINITION}</Text>
        <SettingsPage />
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <Admin />
  </React.StrictMode>,
);
