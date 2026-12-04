import React from 'react';
import ForgeReconciler, { Box } from '@forge/react';
import { pagePadding } from '../components/styles';
import { useViewerClock } from '../hooks/useViewerClock';
import { SettingsPage } from '../settings/SettingsPage';

const Admin = () => {
  useViewerClock();
  return (
    <Box xcss={pagePadding}>
      <SettingsPage />
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <Admin />
  </React.StrictMode>,
);
