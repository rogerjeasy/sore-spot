/** The settings page: the team's rules, and what Sore Spot detected about the site. */
import type { SiteState, TeamSettings } from '../settings';

export interface SettingsView {
  team: TeamSettings;
  site: SiteState;
  /** The order of priorities in force: the team's, or else the site's own. */
  priorityOrder: string[];
  testPipelineOn: boolean;
  /** Only a Jira admin may change the rules. Everyone may read them. */
  canEdit: boolean;
  /** Link types the site has, offered when choosing how follow-ups are marked. */
  linkTypes: string[];
}
