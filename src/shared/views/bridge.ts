/** The pull request check's pairing, as the Rules page shows it. */
export interface BridgeView {
  paired: boolean;
  pairedAt?: string;
  pairedBy?: string;
  /** Only a Jira admin may pair or unpair. */
  canEdit: boolean;
}

/** Shown once, at pairing: what an admin pastes into Bitbucket, or keeps as GitHub secrets. */
export interface BridgePairing extends BridgeView {
  url: string;
  secret: string;
}
