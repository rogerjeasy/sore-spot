import React from 'react';
import ForgeReconciler, { Box } from '@forge/react';
import { Route, Router, useLocation } from '@forge/react/router';
import { pagePadding } from '../components/styles';
import { useViewerClock } from '../hooks/useViewerClock';
import { SettingsPage } from '../settings/SettingsPage';
import { Nav } from './Nav';
import { BoardPage } from './board/BoardPage';
import { CheckPage } from './check/CheckPage';
import { FollowUpPage } from './followUp/FollowUpPage';
import { ReviewPage } from './review/ReviewPage';
import { ProposalsPage } from './proposals/ProposalsPage';
import { StartPage } from './start/StartPage';

/** Settings, opened at pairing when a page sent the reader there for it. */
const SettingsRoute = () => (
  <SettingsPage openPairing={useLocation().search.includes('open=pairing')} />
);

const Pages = () => (
  <Box xcss={pagePadding}>
    <Router fallback={<StartPage />}>
      <Nav>
        <Route path="/start">
          <StartPage />
        </Route>
        <Route path="/board">
          <BoardPage />
        </Route>
        <Route path="/follow-ups">
          <BoardPage />
        </Route>
        <Route path="/check">
          <CheckPage />
        </Route>
        <Route path="/review/:soreSpotId">
          <ReviewPage />
        </Route>
        <Route path="/proposals">
          <ProposalsPage />
        </Route>
        <Route path="/follow-up/:followUpId">
          <FollowUpPage />
        </Route>
        <Route path="/rules">
          <SettingsRoute />
        </Route>
        <Route path="/settings">
          <SettingsRoute />
        </Route>
      </Nav>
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
