/**
 * What one pairing may speak for. A Jira admin pairs a named scope, a GitHub repository or a
 * Bitbucket workspace, and its secret is good for that scope only: a request it signs that
 * names another repository is refused. The site-wide secret paired before scopes existed still
 * speaks for every code host, until an admin removes it. Pure, so every side can share it.
 */

import { normalizeRepository } from '../../core/paths';

export type CodeHost = 'github' | 'bitbucket';

export const CODE_HOSTS: readonly CodeHost[] = ['github', 'bitbucket'];

/** A scoped pairing's id: it rides in the bridge address, so the companion need not be told. */
export const PAIRING_ID = /^[0-9a-f]{16}$/;

/** The query parameter of the bridge address that names the pairing. */
export const PAIRING_PARAMETER = 'pairing';

/** What a scope is, in a person's words. */
export const SCOPE_WORDS: Record<CodeHost, string> = {
  github: 'GitHub repository',
  bitbucket: 'Bitbucket workspace',
};

const GITHUB_REPOSITORY = /^[a-z0-9](?:[a-z0-9-]{0,38})\/[a-z0-9._-]{1,100}$/;
const BITBUCKET_WORKSPACE = /^[a-z0-9][a-z0-9_-]{0,61}$/;

const HOST_PREFIX: Record<CodeHost, RegExp> = {
  github: /^(?:https?:\/\/)?(?:www\.)?github\.com\//,
  bitbucket: /^(?:https?:\/\/)?(?:www\.)?bitbucket\.org\//,
};

/**
 * The scope as Sore Spot keeps it, lower case, or undefined when it is not one. A pasted web
 * address is read too: "https://github.com/acme/api.git" is acme/api.
 */
export function normaliseScope(host: CodeHost, text: string): string | undefined {
  const plain = text
    .trim()
    .toLowerCase()
    .replace(HOST_PREFIX[host], '')
    .replace(/\.git$/, '')
    .replace(/\/+$/, '');
  if (host === 'github') return GITHUB_REPOSITORY.test(plain) ? plain : undefined;
  const workspace = plain.split('/')[0] ?? '';
  return BITBUCKET_WORKSPACE.test(workspace) && !plain.includes('/') ? workspace : undefined;
}

/** How to name a scope that was not read, in one line. */
export const SCOPE_HINT: Record<CodeHost, string> = {
  github:
    'Name the repository as owner/name, such as acme/payments: the name the Action sends as its repository.',
  bitbucket: 'Name the workspace by its id, as in bitbucket.org/acme: acme.',
};

export interface Scope {
  host: CodeHost;
  scope: string;
}

/** The code host a request says it comes from: "github" or "bitbucket", else undefined. */
export const asCodeHost = (value: unknown): CodeHost | undefined =>
  CODE_HOSTS.find((host) => host === value);

/**
 * What each code host's companion sends, and nothing else. Only Bitbucket knows Atlassian
 * accounts, so only it answers; only the GitHub Action reports deployments and past commits.
 */
const KINDS_OF: Record<CodeHost, ReadonlySet<string>> = {
  github: new Set([
    'ping',
    'check',
    'fix_files',
    'deployment',
    'backfill',
    'backfill_keys',
    'backfill_hits',
  ]),
  bitbucket: new Set(['ping', 'check', 'answer', 'fix_files']),
};

export const isKindOf = (host: CodeHost, kind: string): boolean => KINDS_OF[host].has(kind);

/**
 * True when a request naming this repository, from this code host, may be signed by this
 * scope's secret. The code host is part of the scope: a Bitbucket workspace "acme" never
 * speaks for the GitHub repository acme/api. A GitHub repository is itself; a Bitbucket
 * workspace holds every repository named "workspace/...". The repository is read in its
 * canonical spelling (core/paths.ts, normalizeRepository), the same one every later check reads.
 */
export function isInScope(pairing: Scope, repository: string, host?: CodeHost): boolean {
  if (host !== undefined && host !== pairing.host) return false;
  // Read as the rest of Sore Spot reads a repository: "https://github.com/Acme/api.git" is acme/api.
  const named = normalizeRepository(repository) ?? '';
  if (pairing.host === 'github') return named === pairing.scope;
  return named.startsWith(`${pairing.scope}/`);
}

/** The pairing an address names, as `?pairing=<id>`; undefined for an address that names none. */
export function pairingIdInUrl(url: string): string | undefined {
  try {
    const id = new URL(url).searchParams.get(PAIRING_PARAMETER) ?? '';
    return PAIRING_ID.test(id) ? id : undefined;
  } catch {
    return undefined;
  }
}

/** The bridge address for one pairing: the app's address, naming the pairing. */
export function addressFor(url: string, id: string): string {
  const address = new URL(url);
  address.searchParams.set(PAIRING_PARAMETER, id);
  return address.toString();
}
