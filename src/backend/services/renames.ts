/**
 * Following a renamed file (architecture, section 7.6). A code-side source reports that a
 * file moved; every approved place at the old path gets the new path proposed as an alias.
 * Like every place an agent reports, it matches nothing until the incident's owner confirms
 * it on the review page. A confirmed alias matches as well as the old path, never instead.
 */
import { isPlainPath, normalizePath, normalizeRepository } from '../../core/paths';
import type { Requester } from '../requester';
import { candidateEntries, entriesByIds } from '../store/catalogue/footprint';
import {
  approvedRenamesAt,
  findRename,
  proposeRename,
  decideRename,
} from '../store/catalogue/renames';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { recordDecision } from '../store/ledger/decisions';
import type { FootprintEntryRow, SoreSpotWithState } from '../store/rows';
import { requireOwner } from './owner';
import { UserError } from './workItems';

export interface Rename {
  from: string;
  to: string;
  repository?: string;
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

/** Approved files and same-cause places at the old path, or at a confirmed earlier rename. */
async function placesAt(rename: Rename): Promise<FootprintEntryRow[]> {
  const [direct, renamed] = await Promise.all([
    candidateEntries([rename.from], []),
    approvedRenamesAt([rename.from]),
  ]);
  const viaRename = await entriesByIds(renamed.map((row) => row.entryId));
  const byId = new Map([...direct, ...viaRename].map((entry) => [entry.id, entry]));
  return [...byId.values()].filter(
    (entry) =>
      entry.kind !== 'service' &&
      entry.status === 'approved' &&
      sameRepository(entry, rename.repository),
  );
}

const renameLine = (from: string, to: string): string => `${from} → ${to}`;

async function recordReported(ids: string[], rename: Rename, by: Requester): Promise<void> {
  for (const soreSpot of await findSoreSpots(ids)) {
    await recordDecision({
      soreSpotId: soreSpot.id,
      kind: 'report_rename',
      byAccountId: by.accountId,
      byName: by.name,
      detail: { lines: [renameLine(rename.from, rename.to)] },
      world: soreSpot.world,
    });
  }
}

/** Proposes the rename wherever the old path is known. Says nothing about where. */
export async function reportRename(input: Rename, by: Requester): Promise<Rename> {
  const rename = cleaned(input);
  const proposedFor = new Set<string>();
  for (const entry of await placesAt(rename)) {
    const written = await proposeRename({
      entryId: entry.id,
      soreSpotId: entry.soreSpotId,
      fromPath: entry.path ?? rename.from,
      path: rename.to,
      // A report never moves a place to another repository.
      repository: entry.repository ?? rename.repository,
      reportedByAccountId: by.accountId,
      reportedByName: by.name,
    });
    if (written) proposedFor.add(entry.soreSpotId);
  }
  await recordReported([...proposedFor], rename, by);
  return rename;
}

/** The owner confirms or turns down one proposed rename. */
export async function decidePlaceRename(
  soreSpotId: string,
  renameId: string,
  approve: boolean,
  by: Requester,
): Promise<string> {
  const soreSpot: SoreSpotWithState = await requireOwner(soreSpotId);
  const rename = await findRename(renameId);
  if (!rename || rename.soreSpotId !== soreSpot.id) throw new UserError('This rename is not here.');
  const status = approve ? 'approved' : 'rejected';
  const decided = await decideRename(rename.id, {
    status,
    decidedByAccountId: by.accountId,
    decidedByName: by.name,
  });
  if (!decided) throw new UserError('This rename was already decided. Reload to see it.');
  await recordDecision({
    soreSpotId: soreSpot.id,
    kind: approve ? 'approve_rename' : 'reject_rename',
    byAccountId: by.accountId,
    byName: by.name,
    detail: { lines: [renameLine(rename.fromPath, rename.path)] },
    world: soreSpot.world,
  });
  return approve
    ? `${rename.path} now matches as well as ${rename.fromPath}.`
    : 'The rename was turned down. It matches nothing.';
}
