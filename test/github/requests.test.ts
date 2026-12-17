/**
 * The GitHub Action's pure parts: keys, files, signatures and requests. Every request it
 * builds is read by the bridge's own parser, so the two cannot drift apart.
 */
import { describe, expect, it } from 'vitest';
import { parseBridgeRequest } from '../../src/shared/bridge/protocol';
import { isSignedBridgeBody, signBridgeBody } from '../../src/shared/bridge/signature';
import { changeOf } from '../../github/src/files.mjs';
import { keysIn, keysInput, workItemKeyOf } from '../../github/src/keys.mjs';
import {
  checkRequest,
  checkRequests,
  deploymentRequest,
  environmentType,
  fixFilesRequest,
} from '../../github/src/requests.mjs';
import { signBody, signedHeaders } from '../../github/src/sign.mjs';

const FILES = [
  { filename: 'src/payouts.py', status: 'modified' },
  { filename: 'src/new_name.py', status: 'renamed', previous_filename: 'src/old_name.py' },
  { filename: 'src/gone.py', status: 'removed' },
];
const PULL_REQUEST = {
  number: 12,
  title: 'FERN-22 Faster payouts, also OPS-3',
  html_url: 'https://github.com/acme/app/pull/12',
  head: { ref: 'fern/FERN-23-payouts', sha: 'abcdef1234567890' },
};
const RUN = {
  repository: 'acme/app',
  sha: 'abcdef1234567890',
  serverUrl: 'https://github.com',
  workflow: 'Deploy',
  runId: 9_876_543_210,
  runNumber: 42,
};

describe('keys', () => {
  it('reads Jira keys as Jira writes them, in order, each once', () => {
    expect(keysIn(['FERN-22 and OPS-3', 'fern/FERN-22-x', undefined, 'fern-9 OPS-0'])).toEqual([
      'FERN-22',
      'OPS-3',
    ]);
  });
  it('the check is for the title’s first key, else the branch’s', () => {
    expect(workItemKeyOf('FERN-22 Faster', 'FERN-23-x')).toBe('FERN-22');
    expect(workItemKeyOf('Faster payouts', 'fern/FERN-23-x')).toBe('FERN-23');
    expect(workItemKeyOf('Faster payouts', 'main')).toBeUndefined();
  });
  it('the keys input may be lower case, with commas or new lines', () => {
    expect(keysInput('fern-15, FERN-16\nops-2')).toEqual(['FERN-15', 'FERN-16', 'OPS-2']);
  });
});

describe('changeOf', () => {
  it('a rename touches both places; a removed file is not left in place', () => {
    expect(changeOf(FILES)).toEqual({
      paths: ['src/payouts.py', 'src/old_name.py', 'src/new_name.py', 'src/gone.py'],
      renames: [{ from: 'src/old_name.py', to: 'src/new_name.py' }],
      kept: ['src/payouts.py', 'src/new_name.py'],
    });
  });
  it('keeps every path for the check, and the first 500 kept files for a merged pull request', () => {
    const many = Array.from({ length: 600 }, (_, index) => ({ filename: `f${index}.ts` }));
    expect(changeOf(many).paths).toHaveLength(600);
    expect(changeOf(many).kept).toHaveLength(500);
  });
  it('a check of 1,200 paths is three requests of at most 500, each one the bridge reads whole', () => {
    const many = Array.from({ length: 1200 }, (_, index) => ({ filename: `f${index}.ts` }));
    const requests = checkRequests({
      repository: 'acme/app',
      pullRequest: { number: 1, title: 'FERN-22 Move everything' },
      change: changeOf(many),
    });
    expect(requests.map((request) => request.paths.length)).toEqual([500, 500, 200]);
    expect(new Set(requests.flatMap((request) => request.paths)).size).toBe(1200);
    for (const request of requests)
      expect(parseBridgeRequest(JSON.stringify(request))).toMatchObject({
        kind: 'check',
        workItemKey: 'FERN-22',
      });
    // Each says which batch it is, so the last one of a head commit may clear the waiting note.
    expect(
      requests.map((request) => {
        const read = parseBridgeRequest(JSON.stringify(request)) as unknown as Record<
          string,
          unknown
        >;
        return [read.batch, read.batches];
      }),
    ).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });
  it('names the pull request’s author by login, so Sore Spot can count distinct people', () => {
    const [request] = checkRequests({
      repository: 'acme/app',
      pullRequest: { number: 1, title: 'FERN-22 Fix', user: { login: 'octocat' } },
      change: changeOf([{ filename: 'a.ts' }]),
    });
    expect(request).toMatchObject({ login: 'octocat' });
  });
  it('the bridge refuses a check of more than 500 paths, rather than reading part of it', () => {
    const paths = Array.from({ length: 501 }, (_, index) => `f${index}.ts`);
    expect(() =>
      parseBridgeRequest(JSON.stringify({ kind: 'check', repository: 'acme/app', paths })),
    ).toThrow(/at most 500 paths/);
  });
});

describe('signing', () => {
  it('signs exactly as Sore Spot checks', () => {
    expect(signBody('s'.repeat(64), '1800000000000', '{"a":1}')).toBe(
      signBridgeBody('s'.repeat(64), '1800000000000', '{"a":1}'),
    );
  });
  it('the headers it sends are accepted by the bridge’s own rule', () => {
    const body = JSON.stringify({ kind: 'ping' });
    const headers = signedHeaders('k'.repeat(64), body, 1_800_000_000_000);
    expect(
      isSignedBridgeBody(
        'k'.repeat(64),
        {
          timestamp: headers['x-sore-spot-timestamp'],
          signature: headers['x-sore-spot-signature'],
          body,
        },
        1_800_000_000_000,
      ),
    ).toBe(true);
  });
});

const parsed = (request: object) => parseBridgeRequest(JSON.stringify(request));

describe('requests, as the bridge reads them', () => {
  it('a check: paths, renames and the title’s key, and no account', () => {
    const request = checkRequest({
      repository: 'acme/app',
      pullRequest: PULL_REQUEST,
      change: changeOf(FILES),
    });
    expect(parsed(request)).toEqual({
      kind: 'check',
      repository: 'acme/app',
      paths: ['src/payouts.py', 'src/old_name.py', 'src/new_name.py', 'src/gone.py'],
      renames: [{ from: 'src/old_name.py', to: 'src/new_name.py' }],
      workItemKey: 'FERN-22',
      pullRequest: 12,
      headSha: 'abcdef1234567890',
      batches: 1,
    });
    expect(JSON.stringify(request)).not.toMatch(/accountId/);
  });
  it('a check for the key given instead', () => {
    const request = checkRequest({
      repository: 'acme/app',
      pullRequest: PULL_REQUEST,
      change: changeOf(FILES),
      workItemKey: 'OPS-9',
    });
    expect(parsed(request)).toMatchObject({ workItemKey: 'OPS-9' });
  });
  it('a merged pull request’s files: what it left in place, and every key named', () => {
    const request = fixFilesRequest({
      repository: 'acme/app',
      pullRequest: PULL_REQUEST,
      change: changeOf(FILES),
      keys: keysIn([PULL_REQUEST.title, PULL_REQUEST.head.ref]),
    });
    expect(parsed(request)).toEqual({
      kind: 'fix_files',
      repository: 'acme/app',
      pullRequestId: 12,
      title: 'FERN-22 Faster payouts, also OPS-3',
      link: 'https://github.com/acme/app/pull/12',
      keys: ['FERN-22', 'OPS-3', 'FERN-23'],
      paths: ['src/payouts.py', 'src/new_name.py'],
    });
  });
  it('a deployment: the run, its link, the environment and the commit', () => {
    const request = deploymentRequest({
      run: RUN,
      keys: ['FERN-15'],
      state: 'successful',
      environment: { name: 'production', type: 'production' },
    });
    expect(parsed(request)).toEqual({
      kind: 'deployment',
      repository: 'acme/app',
      keys: ['FERN-15'],
      state: 'successful',
      environment: { name: 'production', type: 'production' },
      pipeline: {
        provider: 'GitHub Actions',
        name: 'workflow Deploy',
        runId: 9_876_543_210,
        runNumber: 42,
        link: 'https://github.com/acme/app/actions/runs/9876543210',
      },
      commit: 'abcdef1234567890',
    });
  });
  it('a fork or a mirror names the repository as Sore Spot knows it; the link stays the run’s', () => {
    const request = deploymentRequest({
      run: { ...RUN, repository: 'ada/operations-puppet' },
      repository: 'wikimedia/operations-puppet',
      keys: ['FERN-15'],
      state: 'successful',
      environment: { name: 'production', type: 'production' },
    });
    expect(parsed(request)).toMatchObject({
      repository: 'wikimedia/operations-puppet',
      pipeline: {
        name: 'workflow Deploy, run in ada/operations-puppet',
        link: 'https://github.com/ada/operations-puppet/actions/runs/9876543210',
      },
    });
  });
  it('a rollback names the run it takes back', () => {
    const request = deploymentRequest({
      run: RUN,
      keys: ['FERN-15'],
      state: 'rolled_back',
      environment: { name: 'production', type: 'production' },
      rollbackOf: 9_876_543_000,
    });
    expect(parsed(request)).toMatchObject({ state: 'rolled_back', rollbackOf: 9_876_543_000 });
  });
  it.each([
    ['production', undefined, 'production'],
    ['Prod', undefined, 'production'],
    ['live', '', 'production'],
    ['prod-eu', undefined, 'unmapped'],
    ['prod-eu', 'production', 'production'],
    ['staging', 'Staging', 'staging'],
    ['production', 'somewhere', 'unmapped'],
  ])('environment %s, type %s, is %s', (name, type, expected) => {
    expect(environmentType(name, type)).toBe(expected);
  });
});
