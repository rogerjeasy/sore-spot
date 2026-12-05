/**
 * Following a renamed file (architecture, section 7.6). A code-side source reports that a
 * file moved; every approved place at the old path gains the new path as an alias. The old
 * path keeps matching too, so a report can only widen where a card appears, never silence
 * one. Each sore spot keeps the rename in its history, with who reported it.
 */
import { isPlainPath, normalizePath, normalizeRepository } from '../../core/paths';
import type { Requester } from '../requester';
import { addAlias, aliasesAt } from '../store/catalogue/aliases';
import { candidateEntries, entriesByIds } from '../store/catalogue/footprint';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { recordDecision } from '../store/ledger/decisions';
import type { FootprintEntryRow } from '../store/rows';
import { UserError } from './workItems';

export interface Rename {
  from: string;
  to: string;
  repository?: string;
}

export interface RenameResult {
  from: string;
  to: string;
  followed: boolean;
}

function cleaned(rename: Rename): Rename {
  const from = normalizePath(rename.from);
  const to = normalizePath(rename.to);
  if (!isPlainPath(from) || !isPlainPath(to)) throw new UserError('Name both paths: from and to.');
  if (from === to) throw new UserError('The two paths are the same: nothing was renamed.');
  return { from, to, repository: normalizeRepository(rename.repository) };
}

const sameRepository = (entry: FootprintEntryRow, repository?: string): boolean =>
  !repository || !entry.repository || normalizeRepository(entry.repository) === repository;

/** Approved files and same-cause places at the old path, or at an earlier rename of it. */
async function placesAt(rename: Rename): Promise<FootprintEntryRow[]> {
  const [direct, aliases] = await Promise.all([
    candidateEntries([rename.from], []),
    aliasesAt([rename.from]),
  ]);
  const viaAlias = await entriesByIds(aliases.map((alias) => alias.entryId));
  const byId = new Map([...direct, ...viaAlias].map((entry) => [entry.id, entry]));
  return [...byId.values()].filter(
    (entry) =>
      entry.kind !== 'service' &&
      entry.status === 'approved' &&
      sameRepository(entry, rename.repository),
  );
}

async function recordFollowed(soreSpotIds: string[], rename: Rename, by: Requester): Promise<void> {
  const soreSpots = await findSoreSpots(soreSpotIds);
  for (const soreSpot of soreSpots) {
    await recordDecision({
      soreSpotId: soreSpot.id,
      kind: 'follow_rename',
      byAccountId: by.accountId,
      byName: by.name,
      detail: { lines: [`${rename.from} → ${rename.to}`] },
      world: soreSpot.world,
    });
  }
}

export async function followRename(input: Rename, by: Requester): Promise<RenameResult> {
  const rename = cleaned(input);
  const entries = await placesAt(rename);
  const added = new Set<string>();
  for (const entry of entries) {
    const written = await addAlias({
      entryId: entry.id,
      soreSpotId: entry.soreSpotId,
      path: rename.to,
      // A report never moves a place to another repository.
      repository: entry.repository ?? rename.repository,
      reportedByAccountId: by.accountId,
      reportedByName: by.name,
    });
    if (written) added.add(entry.soreSpotId);
  }
  await recordFollowed([...added], rename, by);
  return { from: rename.from, to: rename.to, followed: entries.length > 0 };
}
