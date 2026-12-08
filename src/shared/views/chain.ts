/** The chain: what the code side shows for an incident's fix and follow-ups. */
import type { WorkItemRef } from './card';

export interface ChainPullRequest {
  title: string;
  id?: string;
  status: string;
  url?: string;
}

export interface ChainDeployment {
  name: string;
  /** Lower case: successful, rolled_back, failed, in_progress, pending, cancelled, unknown. */
  state: string;
  environment: string;
  /** production, staging, testing, development, unmapped. */
  environmentType: string;
  at?: string;
  url?: string;
  sequence?: number;
}

export interface ChainItem {
  workItem: WorkItemRef;
  role: 'fix' | 'follow_up';
  pullRequests: ChainPullRequest[];
  deployments: ChainDeployment[];
}

export interface ChainView {
  /** graph: read just now, as the viewer. snapshot: Sore Spot's stored copy. none: nothing. */
  source: 'graph' | 'snapshot' | 'none';
  readAt?: string;
  items: ChainItem[];
  /** One plain line on why the chain is a copy or missing. */
  note?: string;
  /** Follow-ups this reading found deployed to production: evidence E2. */
  evidenceFor: string[];
  /**
   * Change records linked through "Deployments", read just now as the viewer: one line per
   * work item, "PLAT-12 · Deployed to Test by ITO-179; not yet to Production".
   */
  changeRecords?: string[];
  /** The change records gave new evidence (E5) or proposed a repository: read the review again. */
  changeRecordsNoted?: number;
}
