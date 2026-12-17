/**
 * Answers and confirmations. A changed answer is a new row; the current answer for a
 * change and a sore spot is the latest row, and earlier rows stay.
 */
import {
  createMapper,
  execute,
  insert,
  newId,
  nowIso,
  placeholders,
  select,
  selectOne,
} from '../db';
import type { AnswerRow, ConfirmationRow } from '../rows';

const toAnswer = createMapper<AnswerRow>({
  booleans: ['neededConfirmation'],
  json: ['places'],
  ignore: ['recency'],
});
const toConfirmation = createMapper<ConfirmationRow>();

export type NewAnswer = Omit<AnswerRow, 'id' | 'at'> & { at?: string };

export async function recordAnswer(answer: NewAnswer): Promise<AnswerRow> {
  const row: AnswerRow = { ...answer, id: newId(), at: answer.at ?? nowIso() };
  await insert('answer', { ...row });
  return row;
}

export const findAnswer = (id: string): Promise<AnswerRow | undefined> =>
  selectOne(toAnswer, 'SELECT * FROM answer WHERE id = ?', [id]);

const LATEST_PER_CHANGE = `
  SELECT * FROM (
    SELECT a.*, ROW_NUMBER() OVER (
      PARTITION BY a.sore_spot_id, a.change_key ORDER BY a.at DESC, a.id DESC
    ) AS recency
    FROM answer a WHERE %WHERE%
  ) ranked WHERE recency = 1`;

const latestWhere = (where: string): string => LATEST_PER_CHANGE.replace('%WHERE%', where);

/** The current answer of every change, for these sore spots. */
export async function currentAnswers(soreSpotIds: readonly string[]): Promise<AnswerRow[]> {
  if (soreSpotIds.length === 0) return [];
  const where = `a.sore_spot_id IN (${placeholders(soreSpotIds.length)})`;
  return select(toAnswer, latestWhere(where), [...soreSpotIds]);
}

/** The current answers one change has given, one per sore spot. */
export const currentAnswersOfChange = (changeKey: string): Promise<AnswerRow[]> =>
  select(toAnswer, latestWhere('a.change_key = ?'), [changeKey]);

/**
 * The current answers of a change that apply to one pull request, one per sore spot: the
 * newest given for it, or given with no pull request waiting. One given for another pull
 * request never applies.
 */
export const currentAnswersApplyingTo = (
  changeKey: string,
  pullRequest: string,
): Promise<AnswerRow[]> =>
  select(
    toAnswer,
    latestWhere('a.change_key = ? AND (a.pull_request = ? OR a.pull_request IS NULL)'),
    [changeKey, pullRequest],
  );

/** Binds answers given with no pull request to the one whose check is waiting. */
export async function bindToPullRequest(
  answerIds: readonly string[],
  pullRequest: string,
): Promise<void> {
  if (answerIds.length === 0) return;
  await execute(
    `UPDATE answer SET pull_request = ? WHERE id IN (${placeholders(answerIds.length)}) AND pull_request IS NULL`,
    [pullRequest, ...answerIds],
  );
}

/**
 * At a pull request's check: an answer given with no pull request waiting is bound to this one,
 * the first checked after it. No head commit is filled in: only a person's answer or
 * confirmation gives one. One bound to another pull request is left as it is.
 */
export async function bindAtCheck(
  answerIds: readonly string[],
  pullRequest: string,
): Promise<void> {
  if (answerIds.length === 0) return;
  await bindToPullRequest(answerIds, pullRequest);
}

/** The current answers given for one work item, one per sore spot. */
export const currentAnswersOfWorkItem = (workItemId: string): Promise<AnswerRow[]> =>
  select(toAnswer, latestWhere('a.work_item_id = ?'), [workItemId]);

/**
 * Has an agent working for this person answered on this change, for any sore spot, or for this
 * sore spot on any change since then? The second holds across work items, so a person cannot
 * step around their agent's confirmation by answering under another work item.
 */
export async function agentAnsweredFor(asked: {
  changeKey: string;
  soreSpotId: string;
  accountId: string;
  since: string;
}): Promise<boolean> {
  const rows = await select(
    toAnswer,
    `SELECT * FROM answer WHERE actor_kind = 'agent' AND by_account_id = ?
       AND (change_key = ? OR (sore_spot_id = ? AND at >= ?)) LIMIT 1`,
    [asked.accountId, asked.changeKey, asked.soreSpotId, asked.since],
  );
  return rows.length > 0;
}

/** A person stands behind an agent's answer. An answer is confirmed at most once. */
export async function recordConfirmation(
  confirmation: Omit<ConfirmationRow, 'id' | 'at'>,
): Promise<boolean> {
  // No head commit is written as an empty one: the key holds one per answer and head.
  return insert(
    'confirmation',
    { ...confirmation, headSha: confirmation.headSha ?? '', id: newId(), at: nowIso() },
    { ignoreDuplicate: true },
  );
}

export async function confirmationsOf(answerIds: readonly string[]): Promise<ConfirmationRow[]> {
  if (answerIds.length === 0) return [];
  // Oldest first: an answer confirmed again has several, and the newest is read last.
  const query = `SELECT * FROM confirmation WHERE answer_id IN (${placeholders(answerIds.length)}) ORDER BY at, id`;
  const rows = await select(toConfirmation, query, [...answerIds]);
  // An empty head commit is none.
  return rows.map(({ headSha, ...row }) => (headSha ? { ...row, headSha } : row));
}
