/** Who is behind a request. Identity always comes from the platform, never from the request. */
import { createHash, randomBytes } from 'node:crypto';
import { kvs } from '@forge/kvs';
import type { Actor } from '../shared/domain';

export interface Requester {
  accountId?: string;
  /** A display name, kept only where a name must be shown without a lookup. */
  name?: string;
}

const SECRET_KEY = 'site-secret';
let siteSecret: string | undefined;

/** A secret kept per site, so that a hash of a person cannot be compared across sites. */
async function readSiteSecret(): Promise<string> {
  if (siteSecret) return siteSecret;
  const stored = await kvs.getSecret<string>(SECRET_KEY);
  siteSecret = stored ?? randomBytes(32).toString('hex');
  if (!stored) await kvs.setSecret(SECRET_KEY, siteSecret);
  return siteSecret;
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
