/** How the Settings page names each pairing, and what an admin does with a new secret. */
import { formatDate } from '../format';
import type { BridgePairing, BridgeView, ScopedPairingView } from '../views/bridge';
import { SCOPE_WORDS } from './scope';

export const SHARED_LINE = 'Shared secret (all code hosts) — pair each repository to limit it';

const whenAndWho = (pairedAt?: string, pairedBy?: string): string =>
  `Paired on ${formatDate(pairedAt ?? '')}${pairedBy ? ` by ${pairedBy}` : ''}.`;

export const pairingName = (pairing: Pick<ScopedPairingView, 'host' | 'scope'>): string =>
  `${SCOPE_WORDS[pairing.host]} ${pairing.scope}`;

export const pairingWhen = (pairing: { pairedAt?: string; pairedBy?: string }): string =>
  whenAndWho(pairing.pairedAt, pairing.pairedBy);

export function bridgeStatusLine(view: BridgeView): string {
  if (!view.paired) return 'Not paired. No pull request is checked.';
  const count = view.pairings.length;
  const scoped =
    count === 0 ? '' : `${count} ${count === 1 ? 'code host is' : 'code hosts are'} paired`;
  if (!view.shared) return `${scoped}, each with a secret of its own.`;
  return scoped
    ? `${scoped}, and the shared secret still speaks for every code host.`
    : 'Only the shared secret is paired: it speaks for every code host.';
}

/** Where the new secret goes, step by step, for the code host it was made for. */
export function pastingSteps(pairing: BridgePairing): string[] {
  const only = `This secret is good for ${pairing.made.scope} only: a request it signs that names another repository is refused.`;
  if (pairing.made.host === 'bitbucket')
    return [
      `In Bitbucket, open the ${pairing.made.scope} workspace's settings, then Forge apps, then Sore Spot for Bitbucket. Paste the address and the secret, and pair.`,
      only,
    ];
  return [
    `In GitHub, open ${pairing.made.scope}'s Settings, then Secrets and variables, then Actions. Make two repository secrets: SORE_SPOT_BRIDGE_URL with the address, and SORE_SPOT_BRIDGE_SECRET with the secret.`,
    'The Action must send this repository as its repository: leave its "repository" input empty, or set it to this name.',
    only,
  ];
}
