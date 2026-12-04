/**
 * The one place that talks to Forge SQL. Repositories describe rows in camelCase;
 * this module turns them into snake_case columns and back.
 *
 * Forge SQL runs one statement per call and promises no transaction, so nothing here
 * ever needs two statements to succeed together (architecture, section 11.3).
 */
import { sql } from '@forge/sql';

export type SqlValue = string | number | boolean | null;
type RawRow = Record<string, unknown>;
type Writable = Record<string, unknown>;

export interface ColumnKinds<T> {
  booleans?: ReadonlyArray<keyof T & string>;
  json?: ReadonlyArray<keyof T & string>;
}

export type RowMapper<T> = (raw: RawRow) => T;

const toSnake = (name: string): string =>
  name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const toCamel = (name: string): string =>
  name.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

function parseJson(value: unknown): unknown {
  if (typeof value !== 'string') return value ?? undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/** Builds the function that turns one stored row into its camelCase shape. */
export function createMapper<T>(kinds: ColumnKinds<T> = {}): RowMapper<T> {
  const booleans = new Set<string>(kinds.booleans ?? []);
  const json = new Set<string>(kinds.json ?? []);
  return (raw) => {
    const row: Writable = {};
    for (const [column, value] of Object.entries(raw)) {
      const name = toCamel(column);
      if (value === null || value === undefined) continue;
      if (booleans.has(name)) row[name] = Number(value) === 1;
      else if (json.has(name)) row[name] = parseJson(value);
      else row[name] = value;
    }
    return row as T;
  };
}

function toSqlValue(value: unknown): SqlValue {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'object') return JSON.stringify(value);
  return value as string | number;
}

export const placeholders = (count: number): string => Array(count).fill('?').join(', ');

export async function select<T>(
  mapper: RowMapper<T>,
  query: string,
  params: readonly SqlValue[] = [],
): Promise<T[]> {
  const result = await sql
    .prepare<RawRow>(query)
    .bindParams(...params)
    .execute();
  return (result.rows as RawRow[]).map(mapper);
}

export async function selectOne<T>(
  mapper: RowMapper<T>,
  query: string,
  params: readonly SqlValue[] = [],
): Promise<T | undefined> {
  const rows = await select(mapper, query, params);
  return rows[0];
}

/** Runs a statement that changes rows, and says how many it changed. */
export async function execute(query: string, params: readonly SqlValue[] = []): Promise<number> {
  const result = await sql
    .prepare<{ affectedRows: number }>(query)
    .bindParams(...params)
    .execute();
  const rows = result.rows as unknown as { affectedRows?: number };
  return rows.affectedRows ?? 0;
}

/**
 * One fact, one row. With `ignoreDuplicate`, a row whose natural key already exists is
 * left alone, which is what makes every job safe to run twice. Returns true when a row
 * was written.
 */
export async function insert(
  table: string,
  row: Writable,
  options: { ignoreDuplicate?: boolean } = {},
): Promise<boolean> {
  const names = Object.keys(row);
  const verb = options.ignoreDuplicate ? 'INSERT IGNORE' : 'INSERT';
  const columns = names.map(toSnake).join(', ');
  const query = `${verb} INTO ${table} (${columns}) VALUES (${placeholders(names.length)})`;
  const written = await execute(
    query,
    names.map((name) => toSqlValue(row[name])),
  );
  return written > 0;
}

function assignments(values: Writable, joiner: string): { text: string; params: SqlValue[] } {
  const names = Object.keys(values);
  return {
    text: names.map((name) => `${toSnake(name)} = ?`).join(joiner),
    params: names.map((name) => toSqlValue(values[name])),
  };
}

export async function update(table: string, changes: Writable, where: Writable): Promise<number> {
  const set = assignments(changes, ', ');
  const condition = assignments(where, ' AND ');
  return execute(`UPDATE ${table} SET ${set.text} WHERE ${condition.text}`, [
    ...set.params,
    ...condition.params,
  ]);
}

export async function remove(table: string, where: Writable): Promise<number> {
  const condition = assignments(where, ' AND ');
  return execute(`DELETE FROM ${table} WHERE ${condition.text}`, condition.params);
}

export const newId = (): string => crypto.randomUUID();
export const nowIso = (): string => new Date().toISOString();
