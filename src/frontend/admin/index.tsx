import React from 'react';
import ForgeReconciler, { Box } from '@forge/react';
import { pagePadding } from '../components/styles';
import { SettingsPage } from '../settings/SettingsPage';

ForgeReconciler.render(
  <React.StrictMode>
    <Box xcss={pagePadding}>
      <SettingsPage />
    </Box>
  </React.StrictMode>,
);
