/** Card versions: the words. A new version is a new row; nothing is edited in place. */
import { createMapper, insert, newId, nowIso, placeholders, select, selectOne } from '../db';
import type { CardVersionRow } from '../rows';

const toRow = createMapper<CardVersionRow>();

const LATEST = `
  SELECT c.* FROM card_version c
  WHERE c.version = (SELECT MAX(version) FROM card_version WHERE sore_spot_id = c.sore_spot_id`;

export const latestCard = (soreSpotId: string): Promise<CardVersionRow | undefined> =>
  selectOne(toRow, `${LATEST}) AND c.sore_spot_id = ?`, [soreSpotId]);

/** The words a card may show: the newest version a decision has approved. */
export async function approvedCards(soreSpotIds: readonly string[]): Promise<CardVersionRow[]> {
  if (soreSpotIds.length === 0) return [];
  const query = `${LATEST} AND status = 'approved') AND c.status = 'approved'
    AND c.sore_spot_id IN (${placeholders(soreSpotIds.length)})`;
  return select(toRow, query, [...soreSpotIds]);
}

export type NewCard = Omit<CardVersionRow, 'id' | 'version' | 'createdAt'>;

export async function saveCardVersion(card: NewCard): Promise<CardVersionRow> {
  const previous = await latestCard(card.soreSpotId);
  const row: CardVersionRow = {
    ...card,
    id: newId(),
    version: (previous?.version ?? 0) + 1,
    createdAt: nowIso(),
  };
  await insert('card_version', { ...row });
  return row;
}
