/** Footprint entries: where a sore spot sits. An entry matches only once it is approved. */
import type { FootprintKind } from '../../../shared/domain';
import { normalizePath, normalizeRepository, serviceKey } from '../../../core/paths';
import { createMapper, insert, newId, nowIso, placeholders, select, update } from '../db';
import type { FootprintEntryRow } from '../rows';

const toRow = createMapper<FootprintEntryRow>();

export interface NewPlace {
  kind: FootprintKind;
  repository?: string;
  path?: string;
  serviceName?: string;
}

/** The natural key of a place within one sore spot. */
export function placeKeyOf(place: NewPlace): string {
  if (place.kind === 'service') return `service:${serviceKey(place.serviceName ?? '')}`;
  if (place.kind === 'repo') return `repo:${normalizeRepository(place.repository) ?? ''}`;
  return `file:${normalizeRepository(place.repository) ?? ''}|${normalizePath(place.path ?? '')}`;
}

export type NewEntry = Omit<FootprintEntryRow, 'id' | 'placeKey' | 'serviceKey' | 'addedAt'> & {
  addedAt?: string;
};

/** Adds a place. Returns undefined when the sore spot already holds it. */
export async function addEntry(entry: NewEntry): Promise<FootprintEntryRow | undefined> {
  const row: FootprintEntryRow = {
    ...entry,
    id: newId(),
    repository: normalizeRepository(entry.repository),
    path: entry.path ? normalizePath(entry.path) : undefined,
    serviceKey: entry.serviceName ? serviceKey(entry.serviceName) : undefined,
    placeKey: placeKeyOf(entry),
    addedAt: entry.addedAt ?? nowIso(),
  };
  const written = await insert('footprint_entry', { ...row }, { ignoreDuplicate: true });
  return written ? row : undefined;
}

export const listEntries = (soreSpotId: string): Promise<FootprintEntryRow[]> =>
  select(toRow, 'SELECT * FROM footprint_entry WHERE sore_spot_id = ? ORDER BY added_at', [
    soreSpotId,
  ]);

export async function listEntriesOf(soreSpotIds: readonly string[]): Promise<FootprintEntryRow[]> {
  if (soreSpotIds.length === 0) return [];
  const query = `SELECT * FROM footprint_entry WHERE sore_spot_id IN (${placeholders(soreSpotIds.length)})`;
  return select(toRow, query, [...soreSpotIds]);
}

/**
 * The approved entries that could match these places. The matcher in the core applies
 * the exact rule; this only narrows the read to indexed candidates.
 */
export async function candidateEntries(
  paths: readonly string[],
  serviceKeys: readonly string[],
  repositoryKeys: readonly string[] = [],
): Promise<FootprintEntryRow[]> {
  const conditions: string[] = [];
  if (paths.length) conditions.push(`path IN (${placeholders(paths.length)})`);
  if (serviceKeys.length) conditions.push(`service_key IN (${placeholders(serviceKeys.length)})`);
  // A whole repository, read from a deployment record: it has no path to be found by.
  if (repositoryKeys.length)
    conditions.push(`(kind = 'repo' AND repository IN (${placeholders(repositoryKeys.length)}))`);
  if (conditions.length === 0) return [];
  const query = `SELECT * FROM footprint_entry
    WHERE status = 'approved' AND (${conditions.join(' OR ')})`;
  return select(toRow, query, [...paths, ...serviceKeys, ...repositoryKeys]);
}

export async function entriesByIds(ids: readonly string[]): Promise<FootprintEntryRow[]> {
  if (ids.length === 0) return [];
  const query = `SELECT * FROM footprint_entry WHERE id IN (${placeholders(ids.length)})`;
  return select(toRow, query, [...ids]);
}

export type EntryChanges = Partial<
  Pick<
    FootprintEntryRow,
    'kind' | 'label' | 'reason' | 'watchFor' | 'status' | 'addedByAccountId' | 'addedByName'
  >
>;

export const updateEntry = (id: string, changes: EntryChanges): Promise<number> =>
  update('footprint_entry', changes, { id });
