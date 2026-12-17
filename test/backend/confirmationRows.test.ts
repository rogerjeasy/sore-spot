/**
 * A confirmation is written with its head commit, or an empty one, never none: the database
 * keeps one per answer and head, and an empty head is one like any other. Read back, an empty
 * head is no head.
 */
import { describe, expect, it, vi } from 'vitest';
import type * as Db from '../../src/backend/store/db';

const db = vi.hoisted(() => ({ inserted: [] as Array<Record<string, unknown>> }));
vi.mock('../../src/backend/store/db', async (importOriginal) => ({
  ...(await importOriginal<typeof Db>()),
  insert: async (_table: string, row: Record<string, unknown>) => {
    db.inserted.push(row);
    return true;
  },
  select: async <T>(map: (raw: Record<string, unknown>) => T) => [
    map({ id: 'c1', answer_id: 'a1', head_sha: '', at: '2026-12-01T00:00:00.000Z' }),
    map({ id: 'c2', answer_id: 'a1', head_sha: 'abcdef12', at: '2026-12-02T00:00:00.000Z' }),
  ],
}));

const { confirmationsOf, recordConfirmation } =
  await import('../../src/backend/store/ledger/answers');

describe('confirmation rows', () => {
  it('writes an empty head commit when there is none', async () => {
    await recordConfirmation({ answerId: 'a1', byAccountId: 'tom' });
    await recordConfirmation({ answerId: 'a1', byAccountId: 'tom', headSha: 'abcdef12' });
    expect(db.inserted.map((row) => row.headSha)).toEqual(['', 'abcdef12']);
  });
  it('reads an empty head commit back as none', async () => {
    const rows = await confirmationsOf(['a1']);
    expect(rows.map((row) => row.headSha)).toEqual([undefined, 'abcdef12']);
  });
});
