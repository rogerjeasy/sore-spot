/** What one pairing may speak for, and how the Settings page names it. */
import { describe, expect, it } from 'vitest';
import {
  bridgeStatusLine,
  deployPastingSteps,
  deploySecretLine,
  pastingSteps,
  SHARED_LINE,
} from '../../src/shared/bridge/pairingWords';
import {
  addressFor,
  isInScope,
  isKindOf,
  normaliseScope,
  pairingIdInUrl,
} from '../../src/shared/bridge/scope';
import { BRIDGE_HEADER, bridgeHeaders } from '../../src/shared/bridge/signature';
import type {
  BridgeDeployPairing,
  BridgePairing,
  ScopedPairingView,
} from '../../src/shared/views/bridge';

const ID = '0123456789abcdef';

describe('normaliseScope', () => {
  it.each([
    ['github', 'acme/api', 'acme/api'],
    ['github', ' Acme/API ', 'acme/api'],
    ['github', 'https://github.com/acme/api.git', 'acme/api'],
    ['github', 'github.com/wikimedia/operations-puppet/', 'wikimedia/operations-puppet'],
    ['github', 'acme', undefined],
    ['github', 'acme/api/tree/main', undefined],
    ['github', '-acme/api', undefined],
    ['bitbucket', 'acme', 'acme'],
    ['bitbucket', 'https://bitbucket.org/Acme-Team/', 'acme-team'],
    ['bitbucket', 'acme/api', undefined],
    ['bitbucket', '', undefined],
  ] as const)('%s %j is %j', (host, text, scope) => {
    expect(normaliseScope(host, text)).toBe(scope);
  });
});

describe('isInScope', () => {
  it('a GitHub repository is itself, whatever its case', () => {
    const pairing = { host: 'github', scope: 'acme/api' } as const;
    expect(isInScope(pairing, 'Acme/Api')).toBe(true);
    expect(isInScope(pairing, 'acme/api-2')).toBe(false);
    expect(isInScope(pairing, 'acme/web')).toBe(false);
  });
  it('a Bitbucket workspace holds its own repositories only', () => {
    const pairing = { host: 'bitbucket', scope: 'acme' } as const;
    expect(isInScope(pairing, 'acme/payments')).toBe(true);
    expect(isInScope(pairing, 'acmecorp/payments')).toBe(false);
    expect(isInScope(pairing, 'acme')).toBe(false);
  });
  it('reads a repository however it is spelled, as the rest of Sore Spot reads it', () => {
    const github = { host: 'github', scope: 'acme/api' } as const;
    for (const spelled of [
      'acme/api.git',
      'acme/api/',
      'acme//api',
      'https://github.com/acme/api',
      'git@github.com:acme/api.git',
    ])
      expect(isInScope(github, spelled)).toBe(true);
    expect(isInScope(github, 'https://github.com/acme/web')).toBe(false);
    const workspace = { host: 'bitbucket', scope: 'acme' } as const;
    expect(isInScope(workspace, 'https://bitbucket.org/acme/payments.git')).toBe(true);
    expect(isInScope(workspace, 'git@bitbucket.org:other/acme.git')).toBe(false);
  });
});

describe('the code host is part of the scope', () => {
  it('a Bitbucket workspace never speaks for a GitHub repository of the same name', () => {
    const workspace = { host: 'bitbucket', scope: 'acme' } as const;
    expect(isInScope(workspace, 'acme/api', 'bitbucket')).toBe(true);
    expect(isInScope(workspace, 'acme/api', 'github')).toBe(false);
    const repository = { host: 'github', scope: 'acme/api' } as const;
    expect(isInScope(repository, 'acme/api', 'bitbucket')).toBe(false);
  });
  it('each code host sends only its own kinds of request', () => {
    expect(isKindOf('github', 'answer')).toBe(false);
    expect(isKindOf('github', 'backfill')).toBe(true);
    expect(isKindOf('github', 'backfill_hits')).toBe(true);
    expect(isKindOf('bitbucket', 'backfill_hits')).toBe(false);
    expect(isKindOf('bitbucket', 'answer')).toBe(true);
    expect(isKindOf('bitbucket', 'deployment')).toBe(false);
    expect(isKindOf('bitbucket', 'backfill')).toBe(false);
  });
});

describe('the address names the pairing', () => {
  it('round-trips, and ignores what is not a pairing id', () => {
    const address = addressFor('https://abc.hello.atlassian-dev.net/x1/token', ID);
    expect(address).toBe(`https://abc.hello.atlassian-dev.net/x1/token?pairing=${ID}`);
    expect(pairingIdInUrl(address)).toBe(ID);
    expect(pairingIdInUrl('https://abc.hello.atlassian-dev.net/x1/token')).toBeUndefined();
    expect(pairingIdInUrl('https://x.test/?pairing=nope')).toBeUndefined();
    expect(pairingIdInUrl('not an address')).toBeUndefined();
  });
  it('the signed headers carry the pairing only when there is one', () => {
    expect(bridgeHeaders('a'.repeat(64), '{}', 1, ID)[BRIDGE_HEADER.pairing]).toBe(ID);
    expect(bridgeHeaders('a'.repeat(64), '{}', 1)).not.toHaveProperty(BRIDGE_HEADER.pairing);
  });
});

const PAIRING: ScopedPairingView = {
  id: ID,
  host: 'github',
  scope: 'acme/api',
  pairedAt: '2026-12-01T10:00:00.000Z',
};

describe('pairing words', () => {
  it('says what is paired, and that the shared secret still speaks for all', () => {
    const base = { canEdit: true, pairings: [] };
    expect(bridgeStatusLine({ ...base, paired: false })).toMatch(/Not paired/);
    expect(bridgeStatusLine({ ...base, paired: true, shared: {} })).toMatch(
      /Only the shared secret/,
    );
    expect(bridgeStatusLine({ ...base, paired: true, pairings: [PAIRING] })).toBe(
      '1 code host is paired, each with a secret of its own.',
    );
    expect(
      bridgeStatusLine({ ...base, paired: true, shared: {}, pairings: [PAIRING, PAIRING] }),
    ).toMatch(/^2 code hosts are paired, and the shared secret still speaks/);
    expect(SHARED_LINE).toBe('Shared secret (all code hosts) — pair each repository to limit it');
  });
  it('tells a GitHub admin which secrets to make, and that the secret is for one repository', () => {
    const made = { made: PAIRING, url: 'u', secret: 's' } as BridgePairing;
    const steps = pastingSteps(made).join(' ');
    expect(steps).toMatch(/SORE_SPOT_BRIDGE_URL/);
    expect(steps).toMatch(/good for acme\/api only/);
    const bitbucket = { ...made, made: { ...PAIRING, host: 'bitbucket', scope: 'acme' } };
    expect(pastingSteps(bitbucket as BridgePairing)[0]).toMatch(/acme workspace's settings/);
  });
  it('recommends a deployment secret for a GitHub repository, kept in its production environment', () => {
    const made = { made: PAIRING, url: 'u', secret: 's' } as BridgePairing;
    expect(pastingSteps(made).join(' ')).toMatch(/Make a deployment secret/);
    // A pairing made before deployments needed a secret of their own: a warning on it.
    expect(deploySecretLine(PAIRING)).toContain(
      'Any branch’s workflow can report a deployment for this repository. Make a deployment secret.',
    );
    expect(deploySecretLine({ ...PAIRING, checkSecretDeploys: false })).toMatch(
      /^Deployments are refused until a deployment secret is made/,
    );
    expect(deploySecretLine({ ...PAIRING, checkSecretDeploys: true })).toContain(
      'Any branch’s workflow can report a deployment for this repository.',
    );
    const kept = { ...PAIRING, deploySecretAt: '2026-12-17T10:00:00.000Z', deploySecretBy: 'Dana' };
    expect(deploySecretLine(kept)).toMatch(
      /^Deployments are reported with a deployment secret of its own, made on .* by Dana\./,
    );
    const steps = deployPastingSteps({
      made: kept,
      url: 'u',
      deploySecret: 'd',
    } as BridgeDeployPairing).join(' ');
    expect(steps).toMatch(/Environments, then production/);
    expect(steps).toMatch(/SORE_SPOT_DEPLOY_SECRET/);
    expect(steps).toMatch(/bridge-secret: \$\{\{ secrets.SORE_SPOT_DEPLOY_SECRET \}\}/);
    expect(steps).toMatch(/refused from now on/);
  });
});
