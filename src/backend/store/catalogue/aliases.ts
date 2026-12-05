/** Renamed files: a footprint entry's later paths. */
import { normalizePath } from '../../../core/paths';
import { createMapper, insert, newId, nowIso, placeholders, select } from '../db';
import type { FootprintAliasRow } from '../rows';

const toRow = createMapper<FootprintAliasRow>();

export type NewAlias = Omit<FootprintAliasRow, 'id' | 'at'>;

/** A second report of the same rename adds nothing. */
export const addAlias = (alias: NewAlias): Promise<boolean> =>
  insert(
    'footprint_alias',
    { ...alias, path: normalizePath(alias.path), id: newId(), at: nowIso() },
    { ignoreDuplicate: true },
  );

export async function aliasesAt(paths: readonly string[]): Promise<FootprintAliasRow[]> {
  if (paths.length === 0) return [];
  const query = `SELECT * FROM footprint_alias WHERE path IN (${placeholders(paths.length)})`;
  return select(toRow, query, [...paths]);
}
