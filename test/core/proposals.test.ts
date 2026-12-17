/**
 * Proposed files, waiting for the incident's owner, gathered from every sore spot into one pass.
 * The selection is pure: which files wait, which sore spots a viewer may decide, and which
 * files one approval may touch.
 */
import { describe, expect, it } from 'vitest';
import type { ProposalEntry, ProposalSoreSpot } from '../../src/core/proposals';
import { approvedLine, PROPOSALS, sourceLine } from '../../src/shared/proposalWords';
import { mayApprove, proposalSource, selectProposals, toApprove } from '../../src/core/proposals';

const entry = (id: string, change: Partial<ProposalEntry> = {}): ProposalEntry => ({
  id,
  soreSpotId: 's1',
  kind: 'file',
  path: `src/${id}.ts`,
  repository: 'acme/payments',
  source: 'pull_request',
  status: 'proposed',
  reason: 'pull request #12 in acme/payments',
  addedAt: '2026-12-01T00:00:00Z',
  ...change,
});

const soreSpot = (id: string, change: Partial<ProposalSoreSpot> = {}): ProposalSoreSpot => ({
  id,
  state: 'proposed',
  ...change,
});

const quiet = { isNoise: (path: string) => path.endsWith('package-lock.json') };

describe('which proposed files wait for a person', () => {
  it('gathers the proposed files of each sore spot, one proposal per sore spot', () => {
    const found = selectProposals(
      [soreSpot('s1'), soreSpot('s2')],
      [entry('a'), entry('b'), entry('c', { soreSpotId: 's2', source: 'agent' })],
      quiet,
    );
    expect(found.map((each) => [each.soreSpotId, each.entries.map((e) => e.id)])).toEqual([
      ['s1', ['a', 'b']],
      ['s2', ['c']],
    ]);
  });

  it('keeps out what was already decided: approved, or turned down by the owner', () => {
    const found = selectProposals(
      [soreSpot('s1')],
      [entry('a', { status: 'approved' }), entry('b', { status: 'removed' }), entry('c')],
      quiet,
    );
    expect(found[0]?.entries.map((each) => each.id)).toEqual(['c']);
  });

  it('keeps out what the owner named, and services and repositories from records', () => {
    const found = selectProposals(
      [soreSpot('s1')],
      [
        entry('a', { source: 'owner' }),
        entry('b', { source: 'records', kind: 'service', path: undefined }),
        entry('c', { source: 'records', kind: 'repo', path: undefined }),
      ],
      quiet,
    );
    expect(found).toEqual([]);
  });

  it('keeps the noise filters: a lock file or a repository-wide file never enters', () => {
    const found = selectProposals(
      [soreSpot('s1')],
      [entry('a', { path: 'package-lock.json' }), entry('b', { path: '.github/workflows/ci.yml' })],
      quiet,
    );
    expect(found).toEqual([]);
  });

  it('leaves out sore spots that are silent: healed or retired', () => {
    const found = selectProposals(
      [soreSpot('s1', { state: 'healed' }), soreSpot('s2', { state: 'retired' })],
      [entry('a'), entry('b', { soreSpotId: 's2' })],
      quiet,
    );
    expect(found).toEqual([]);
  });

  it('lists the viewer’s own incidents first, then the ones with most files', () => {
    const found = selectProposals(
      [soreSpot('s1'), soreSpot('s2'), soreSpot('s3', { ownerAccountId: 'me' })],
      [
        entry('a'),
        entry('b', { soreSpotId: 's2' }),
        entry('c', { soreSpotId: 's2' }),
        entry('d', { soreSpotId: 's3' }),
      ],
      quiet,
      'me',
    );
    expect(found.map((each) => each.soreSpotId)).toEqual(['s3', 's2', 's1']);
  });
});

describe('the rights filter: only incidents the viewer may decide today', () => {
  it('keeps the proposals whose incident the viewer may edit, and no other', () => {
    const found = selectProposals(
      [soreSpot('s1'), soreSpot('s2')],
      [entry('a'), entry('b', { soreSpotId: 's2' })],
      quiet,
    );
    expect(mayApprove(found, new Set(['s2'])).map((each) => each.soreSpotId)).toEqual(['s2']);
    expect(mayApprove(found, new Set())).toEqual([]);
  });
});

describe('what one approval may touch', () => {
  const stored = [
    entry('a'),
    entry('b', { status: 'removed' }),
    entry('c'),
    entry('d', { path: 'package-lock.json' }),
  ];

  it('approves only the files the person saw that still wait', () => {
    expect(toApprove(stored, ['a', 'b', 'd'], quiet).map((each) => each.id)).toEqual(['a']);
  });

  it('never approves a file that arrived after the screen was read', () => {
    expect(toApprove(stored, ['a'], quiet).map((each) => each.id)).toEqual(['a']);
    expect(toApprove(stored, [], quiet)).toEqual([]);
  });
});

describe('where a proposed file came from', () => {
  it('names a merged pull request, past commits, a coding agent, and a hunt apart', () => {
    expect(proposalSource(entry('a'))).toBe('pull_request');
    expect(
      proposalSource(entry('b', { reason: 'past commits naming PAY-12 in acme/payments' })),
    ).toBe('backfill');
    expect(proposalSource(entry('c', { source: 'agent', reason: undefined }))).toBe('agent');
    expect(proposalSource(entry('d', { source: 'agent', kind: 'rhyme' }))).toBe('hunt');
  });
});

describe('the pass in words', () => {
  it('is one action, said the same on Start here and the board', () => {
    expect(PROPOSALS.action(1)).toBe('Approve files for 1 incident');
    expect(PROPOSALS.action(7)).toBe('Approve files for 7 incidents');
  });

  it('names files, never sore spots, so it cannot be read as the sore spots to review', () => {
    expect(PROPOSALS.title).toBe('Files waiting for you to approve');
    expect(PROPOSALS.empty).toContain('No files wait for you to approve');
    expect(PROPOSALS.empty).toContain('New sore spots to review are on Follow-ups');
  });

  it('names where each file came from', () => {
    const file = { id: 'a', path: 'src/a.ts', addedAt: '2026-12-01' };
    expect(
      sourceLine({ ...file, source: 'pull_request', reason: 'pull request #12 in acme/payments' }),
    ).toBe('From the merged pull request #12 in acme/payments');
    expect(
      sourceLine({ ...file, source: 'backfill', reason: 'past commits naming PAY-12 in acme/pay' }),
    ).toBe('From past commits naming PAY-12 in acme/pay');
    expect(sourceLine({ ...file, source: 'agent', addedBy: { name: 'Inès' } })).toBe(
      'Reported by a coding agent, for Inès',
    );
  });

  it('says what was approved and what was left, and why', () => {
    expect(approvedLine({ files: 5, incidents: 2, refused: 1, alreadyDecided: 0 })).toBe(
      'Approved, with your name: 5 files on 2 incidents. They now count hits. 1 incident needed the right to edit it, so its files were left.',
    );
    expect(approvedLine({ files: 0, incidents: 0, refused: 0, alreadyDecided: 2 })).toBe(
      'Nothing was approved. 2 incidents had their files decided already. Reload to see them.',
    );
  });
});
