/** The pull request check's pairings, as the Settings page shows them. */
import type { CodeHost } from '../bridge/scope';

/** One code host scope, paired with a secret of its own. */
export interface ScopedPairingView {
  id: string;
  host: CodeHost;
  /** A GitHub repository, owner/name, or a Bitbucket workspace, lower case. */
  scope: string;
  pairedAt: string;
  pairedBy?: string;
  /**
   * The check's cards are written where the public may read them: each says only the incident's
   * key and whom to ask. Absent on a pairing made before the setting existed: taken as public.
   */
  publicRepository?: boolean;
}

export interface BridgeView {
  /** At least one pairing, of any kind, exists. */
  paired: boolean;
  /** The site-wide secret paired before scopes existed: good for every code host, until removed. */
  shared?: { pairedAt?: string; pairedBy?: string; publicRepository?: boolean };
  pairings: ScopedPairingView[];
  /** Only a Jira admin may pair or unpair. */
  canEdit: boolean;
}

/** Shown once, at pairing: what an admin pastes into Bitbucket, or keeps as GitHub secrets. */
export interface BridgePairing extends BridgeView {
  made: ScopedPairingView;
  url: string;
  secret: string;
}
