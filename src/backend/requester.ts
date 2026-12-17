/** Who is behind a request. Identity always comes from the platform, never from the request. */
import { createHash, randomBytes } from 'node:crypto';
import { kvs } from '@forge/kvs';
import type { Actor } from '../shared/domain';
import { perInstallation } from './installation';

export interface Requester {
  accountId?: string;
  /** A display name, kept only where a name must be shown without a lookup. */
  name?: string;
}

const SECRET_KEY = 'site-secret';
const remembered = perInstallation<string>();

/**
 * The first use makes the secret. Two first uses at once may both try: it is written only if
 * absent, and whichever lost reads the one that won, so every hash uses the same secret.
 */
async function makeSiteSecret(): Promise<string> {
  const made = randomBytes(32).toString('hex');
  try {
    await kvs.setSecret(SECRET_KEY, made, { keyPolicy: 'FAIL_IF_EXISTS' });
    return made;
  } catch (error) {
    const won = await kvs.getSecret<string>(SECRET_KEY);
    if (won) return won;
    throw error;
  }
}

/** A secret kept per site, so that a hash of a person cannot be compared across sites. */
async function readSiteSecret(): Promise<string> {
  const known = remembered.get();
  if (known) return known;
  const secret = (await kvs.getSecret<string>(SECRET_KEY)) ?? (await makeSiteSecret());
  remembered.set(secret);
  return secret;
}

/**
 * On a touch, only a one-way hash of the person is kept: enough to count distinct people,
 * never enough to list them (architecture, section 13.4).
 */
export async function actorHash(actor: Actor): Promise<string> {
  const secret = await readSiteSecret();
  const identity = actor.accountId
    ? `${actor.kind}:${actor.accountId}`
    : actor.externalId
      ? `${actor.kind}:outside:${actor.externalId}`
      : `${actor.kind}:nobody`;
  return createHash('sha256').update(`${secret}:${identity}`).digest('hex');
}

/** A hash for a person who is not an account, as in the sample world. */
export const sampleActorHash = (label: string): string =>
  createHash('sha256').update(`sample:${label}`).digest('hex');
