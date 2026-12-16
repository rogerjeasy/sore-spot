/** Answers, as a card or a list shows them. */
import { isAnswerAcceptable } from '../../core/threshold';
import type { AnswerView } from '../../shared/views/card';
import { findWorkItems } from '../store/catalogue/workItems';
import { confirmationsOf } from '../store/ledger/answers';
import type { AnswerRow, ConfirmationRow } from '../store/rows';
import { toPerson, toWorkItemRef } from './refs';

function toView(
  answer: AnswerRow,
  confirmation: ConfirmationRow | undefined,
  refs: Map<string, AnswerView['workItem']>,
): AnswerView {
  const acceptable = isAnswerAcceptable({
    actorKind: answer.actorKind,
    neededConfirmation: answer.neededConfirmation,
    confirmed: confirmation !== undefined,
  });
  return {
    id: answer.id,
    kind: answer.kind,
    line: answer.line,
    by: toPerson(answer.byAccountId, answer.byName) ?? {},
    actorKind: answer.actorKind,
    at: answer.at,
    unconfirmed: !acceptable,
    confirmedBy: confirmation ? toPerson(confirmation.byAccountId, confirmation.byName) : undefined,
    confirmedAt: confirmation?.at,
    waitingFor: answer.followUpId ? refs.get(answer.followUpId) : undefined,
    workItem: answer.workItemId ? refs.get(answer.workItemId) : undefined,
  };
}

export async function toAnswerViews(
  answers: readonly AnswerRow[],
): Promise<Map<string, AnswerView>> {
  const itemIds = answers.flatMap((answer) => [answer.followUpId, answer.workItemId]);
  const [confirmations, items] = await Promise.all([
    confirmationsOf(answers.map((answer) => answer.id)),
    findWorkItems([...new Set(itemIds.filter((id): id is string => id !== undefined))]),
  ]);
  const confirmationOf = new Map(confirmations.map((row) => [row.answerId, row]));
  const refs = new Map(items.map((item) => [item.id, toWorkItemRef(item)]));
  return new Map(
    answers.map((answer) => [answer.id, toView(answer, confirmationOf.get(answer.id), refs)]),
  );
}
