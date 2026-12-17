/**
 * The pairing with Sore Spot in Jira: its address and the shared secret, kept encrypted.
 * Only an address on Forge's own web trigger hosts is accepted.
 */
import { kvs } from '@forge/kvs';
import { PlainError } from '../shared/api';

export interface Pairing {
  url: string;
  secret: string;
}

interface PairingState {
  savedAt: string;
  host: string;
}

const SECRET_KEY = 'pairing';
const STATE_KEY = 'pairing-state';
const HOSTS = ['.webtrigger.atlassian.app', '.hello.atlassian-dev.net'];

export const readPairing = (): Promise<Pairing | undefined> => kvs.getSecret<Pairing>(SECRET_KEY);

export const readPairingState = (): Promise<PairingState | undefined> =>
  kvs.get<PairingState>(STATE_KEY);

/** Keeps only an https address on a Forge web trigger host, and a secret of the right shape. */
export function toPairing(url: string, secret: string): Pairing {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new PlainError('Paste the address exactly as Sore Spot showed it.');
  }
  const onForge = HOSTS.some((host) => parsed.hostname.endsWith(host));
  if (parsed.protocol !== 'https:' || !onForge)
    throw new PlainError(
      'That is not a Sore Spot address. Copy it from Sore Spot’s Settings page.',
    );
  if (!/^[0-9a-f]{64}$/.test(secret.trim()))
    throw new PlainError('That is not a Sore Spot secret. Pair again in Jira and copy it.');
  return { url: parsed.toString(), secret: secret.trim() };
}

export async function savePairing(pairing: Pairing): Promise<void> {
  const state: PairingState = {
    savedAt: new Date().toISOString(),
    host: new URL(pairing.url).hostname,
  };
  await kvs.setSecret(SECRET_KEY, pairing);
  await kvs.set(STATE_KEY, state);
}

export async function removePairing(): Promise<void> {
  await Promise.all([kvs.deleteSecret(SECRET_KEY), kvs.delete(STATE_KEY)]);
}
