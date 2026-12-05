/** The model's drafts. Each request is one row: its count is the cap's measure. */
import { createMapper, insert, newId, nowIso, select, selectOne, update } from '../db';
import type { ModelDraftRow } from '../rows';

const toRow = createMapper<ModelDraftRow>();

export type NewDraft = Pick<
  ModelDraftRow,
  'soreSpotId' | 'requestedByAccountId' | 'requestedByName'
>;

export async function createDraft(draft: NewDraft): Promise<ModelDraftRow> {
  const row: ModelDraftRow = { ...draft, id: newId(), status: 'pending', requestedAt: nowIso() };
  await insert('model_draft', { ...row });
  return row;
}

export const findDraft = (id: string): Promise<ModelDraftRow | undefined> =>
  selectOne(toRow, 'SELECT * FROM model_draft WHERE id = ?', [id]);

export const draftsOf = (soreSpotId: string): Promise<ModelDraftRow[]> =>
  select(toRow, 'SELECT * FROM model_draft WHERE sore_spot_id = ? ORDER BY requested_at DESC', [
    soreSpotId,
  ]);

export type DraftWords = Pick<ModelDraftRow, 'model' | 'whatHappened' | 'watchFor' | 'signs'>;

export const markDrafted = (id: string, words: DraftWords): Promise<number> =>
  update('model_draft', { ...words, status: 'done', doneAt: nowIso() }, { id });

export const markDraftFailed = (id: string, error: string, model?: string): Promise<number> =>
  update(
    'model_draft',
    { status: 'failed', error: error.slice(0, 500), model, doneAt: nowIso() },
    { id },
  );
