/** Where the pairings and their secrets are kept: secrets encrypted, the list as one value. */
import { kvs } from '@forge/kvs';
import type { ScopedPairingView } from '../../shared/views/bridge';

/** The site-wide pairing, as it was kept before scopes: never renamed, so it keeps working. */
export const SHARED_SECRET_KEY = 'bridge-secret';
export const SHARED_STATE_KEY = 'bridge-pairing';
export const PAIRINGS_KEY = 'bridge-pairings';
export const secretKeyOf = (id: string): string => `bridge-secret:${id}`;
export const deploySecretKeyOf = (id: string): string => `bridge-deploy-secret:${id}`;

interface PairingState {
  pairedAt: string;
  pairedBy?: string;
}

interface Pairings {
  pairings: ScopedPairingView[];
}

export const readShared = (): Promise<PairingState | undefined> =>
  kvs.get<PairingState>(SHARED_STATE_KEY);

export const readScoped = async (): Promise<ScopedPairingView[]> =>
  (await kvs.get<Pairings>(PAIRINGS_KEY))?.pairings ?? [];

export const writeScoped = (pairings: ScopedPairingView[]): Promise<void> =>
  kvs.set(PAIRINGS_KEY, { pairings } satisfies Pairings);
