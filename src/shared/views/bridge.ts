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
  /**
   * When a deployment secret of its own was made for this pairing (GitHub only). Then only that
   * secret reports a deployment, and it reports nothing else: kept in a protected environment,
   * it is out of reach of a branch, which needs the check's secret on every pull request.
   */
  deploySecretAt?: string;
  deploySecretBy?: string;
  /**
   * Whether the check's secret may report a deployment while the pairing has no deployment
   * secret. False on a GitHub pairing made since deployments needed a secret of their own,
   * unless an admin allowed it (true). Absent on a pairing made before: it still may, and
   * Settings warns.
   */
  checkSecretDeploys?: boolean;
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

/** Shown once, when a deployment secret is made: what an admin keeps as a GitHub environment secret. */
export interface BridgeDeployPairing extends BridgeView {
  made: ScopedPairingView;
  url: string;
  deploySecret: string;
}
