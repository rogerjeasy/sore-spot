/**
 * What a screen sends back of the head commits it showed: an opaque token per waiting pull
 * request and head, a keyed hash, so a restricted card never names a pull request and a screen
 * cannot make up a head it was not shown. The key is the installation's own, kept encrypted.
 */
import { createHmac, randomBytes } from 'node:crypto';
import { kvs } from '@forge/kvs';

const KEY = 'seen-head-key';
/** A token: the first 32 hex characters of the keyed hash. */
export const SEEN_TOKEN = /^[0-9a-f]{32}$/;

/**
 * The key, made on first use. Two first uses at once may both try: it is written only if
 * absent, and whichever lost reads the one that won, so a token made by either verifies.
 */
async function keyOf(): Promise<string> {
  const kept = await kvs.getSecret<string>(KEY);
  if (typeof kept === 'string' && kept) return kept;
  const made = randomBytes(32).toString('hex');
  try {
    await kvs.setSecret(KEY, made, { keyPolicy: 'FAIL_IF_EXISTS' });
    return made;
  } catch (error) {
    const won = await kvs.getSecret<string>(KEY);
    if (typeof won === 'string' && won) return won;
    throw error;
  }
}

/**
 * The token a screen sends to choose one waiting pull request: it names the pull request to the
 * server only, so a viewer shown restricted cards chooses among numbers, not names.
 */
export async function choiceTokenOf(pullRequest: string): Promise<string> {
  const key = await keyOf();
  return createHmac('sha256', key).update(`choice\n${pullRequest}`).digest('hex').slice(0, 32);
}

/** The token of one pull request at one head commit. */
export async function tokenOf(pullRequest: string, headSha: string): Promise<string> {
  const key = await keyOf();
  return createHmac('sha256', key).update(`${pullRequest}\n${headSha}`).digest('hex').slice(0, 32);
}
