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
  /** Columns a query adds for its own use, such as a ranking, that are no part of the row. */
  ignore?: ReadonlyArray<string>;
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
  const ignore = new Set<string>(kinds.ignore ?? []);
  return (raw) => {
    const row: Writable = {};
    for (const [column, value] of Object.entries(raw)) {
      const name = toCamel(column);
      if (value === null || value === undefined || ignore.has(name)) continue;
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

const MAX_ROWS = 1000;

/**
 * " LIMIT 100". Forge SQL refuses a bound value here, so the number is written into the
 * statement, after being forced to a whole number in a safe range.
 */
export const limitTo = (rows: number): string =>
  ` LIMIT ${Math.min(Math.max(Math.trunc(rows) || 1, 1), MAX_ROWS)}`;

interface SqlFailure {
  message?: string;
  context?: { debug?: { sqlMessage?: string; message?: string } };
}

const MAX_STATEMENT = 240;

/**
 * A statement the database refused. The message carries the database's own words with
 * every quoted value taken out, and the statement without its values, so it is safe to log.
 */
export class StoreError extends Error {
  constructor(query: string, cause: unknown) {
    const failure = cause as SqlFailure;
    const debug = failure.context?.debug;
    const said = debug?.sqlMessage ?? debug?.message ?? failure.message ?? String(cause);
    // The database may quote a stored value in its message. Values never reach a log.
    const reason = said.replace(/'[^']*'|"[^"]*"/g, '?');
    const statement = query.replace(/\s+/g, ' ').trim().slice(0, MAX_STATEMENT);
    super(`${reason} In: ${statement}`);
    this.name = 'StoreError';
  }
}

async function run<T>(query: string, params: readonly SqlValue[]) {
  try {
    return await sql
      .prepare<T>(query)
      .bindParams(...params)
      .execute();
  } catch (error) {
    throw new StoreError(query, error);
  }
}

export async function select<T>(
  mapper: RowMapper<T>,
  query: string,
  params: readonly SqlValue[] = [],
): Promise<T[]> {
  const result = await run<RawRow>(query, params);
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
  const result = await run<{ affectedRows: number }>(query, params);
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

/**
 * Many rows of one table in one statement, all with the same columns, as `insert` writes one.
 * Returns how many were written: with `ignoreDuplicate`, a row already there is not counted.
 */
export async function insertMany(
  table: string,
  rows: readonly Writable[],
  options: { ignoreDuplicate?: boolean } = {},
): Promise<number> {
  const [first] = rows;
  if (!first) return 0;
  const names = Object.keys(first);
  const verb = options.ignoreDuplicate ? 'INSERT IGNORE' : 'INSERT';
  const columns = names.map(toSnake).join(', ');
  const values = rows.map(() => `(${placeholders(names.length)})`).join(', ');
  return execute(
    `${verb} INTO ${table} (${columns}) VALUES ${values}`,
    rows.flatMap((row) => names.map((name) => toSqlValue(row[name]))),
  );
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
