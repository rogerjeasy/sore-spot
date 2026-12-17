/**
 * The schema flag is raised with every change to the tables: a site already on the old flag
 * would never run the new migration, and its first read of the new column would fail. Since
 * v005 (flag v010) the flag has stayed five ahead of the latest change.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/backend/store/schema/migrate.ts', 'utf8');

describe('the schema flag', () => {
  it('is raised with the latest change', () => {
    const changes = [...source.matchAll(/'v(\d{3})_[a-z_]+'/g)].map((m) => Number(m[1]));
    const flag = Number(/SCHEMA_FLAG = 'schema:v(\d{3})'/.exec(source)?.[1]);
    expect(flag - Math.max(...changes)).toBe(5);
  });
});
