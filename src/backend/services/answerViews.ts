/** Answers, as a card or a list shows them. */
import { isAnswerAcceptable } from '../../core/threshold';
import type { AnswerView } from '../../shared/views/card';
import { coversLine } from '../../shared/answerWords';
import { entriesByIds } from '../store/catalogue/footprint';
import { findWorkItems } from '../store/catalogue/workItems';
import { confirmationsOf } from '../store/ledger/answers';
import type { AnswerRow, ConfirmationRow } from '../store/rows';
import { toPerson, toWorkItemRef } from './refs';

function toView(
  answer: AnswerRow,
  confirmation: ConfirmationRow | undefined,
  refs: Map<string, AnswerView['workItem']>,
  names: Map<string, string>,
): AnswerView {
  const covered = (answer.places ?? []).flatMap((id) => names.get(id) ?? []);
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
    ...(covered.length ? { covers: coversLine(covered) } : {}),
    ...(answer.pullRequest ? { pullRequest: answer.pullRequest } : {}),
  };
}

export async function toAnswerViews(
  answers: readonly AnswerRow[],
): Promise<Map<string, AnswerView>> {
  const itemIds = answers.flatMap((answer) => [answer.followUpId, answer.workItemId]);
  const entryIds = [...new Set(answers.flatMap((answer) => answer.places ?? []))];
  const [confirmations, items, entries] = await Promise.all([
    confirmationsOf(answers.map((answer) => answer.id)),
    findWorkItems([...new Set(itemIds.filter((id): id is string => id !== undefined))]),
    entryIds.length ? entriesByIds(entryIds) : [],
  ]);
  const confirmationOf = new Map(confirmations.map((row) => [row.answerId, row]));
  const refs = new Map(items.map((item) => [item.id, toWorkItemRef(item)]));
  const names = new Map(
    entries.flatMap((entry) => {
      const name = entry.path ?? entry.serviceName ?? entry.repository;
      return name ? [[entry.id, name] as const] : [];
    }),
  );
  return new Map(
    answers.map((answer) => [
      answer.id,
      toView(answer, confirmationOf.get(answer.id), refs, names),
    ]),
  );
}
