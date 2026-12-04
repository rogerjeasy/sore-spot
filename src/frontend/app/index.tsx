import React from 'react';
import ForgeReconciler, { Box, Stack } from '@forge/react';
import { Route, Router } from '@forge/react/router';
import { pagePadding } from '../components/styles';
import { useViewerClock } from '../hooks/useViewerClock';
import { SettingsPage } from '../settings/SettingsPage';
import { Nav } from './Nav';
import { BoardPage } from './board/BoardPage';
import { CheckPage } from './check/CheckPage';
import { FollowUpPage } from './followUp/FollowUpPage';
import { ReviewPage } from './review/ReviewPage';
import { StartPage } from './start/StartPage';

const Pages = () => (
  <Box xcss={pagePadding}>
    <Router fallback={<StartPage />}>
      <Stack space="space.300">
        <Nav />
        <Route path="/start">
          <StartPage />
        </Route>
        <Route path="/board">
          <BoardPage />
        </Route>
        <Route path="/check">
          <CheckPage />
        </Route>
        <Route path="/review/:soreSpotId">
          <ReviewPage />
        </Route>
        <Route path="/follow-up/:followUpId">
          <FollowUpPage />
        </Route>
        <Route path="/rules">
          <SettingsPage />
        </Route>
      </Stack>
    </Router>
  </Box>
);

const App = () => {
  useViewerClock();
  return <Pages />;
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
