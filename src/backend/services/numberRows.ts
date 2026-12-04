/**
 * The rows behind a number. Every number on the board and the panel opens the changes
 * and answers it counts. Rows show work items and answers, never a list of people.
 */
import { windowStart } from '../../core/pressure';
import type { World } from '../../shared/domain';
import type { NumberKind, NumberRows } from '../../shared/views/board';
import type { TouchRow as TouchView } from '../../shared/views/pressure';
import { findSoreSpots, listSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { currentAnswers } from '../store/ledger/answers';
import { touchesSince } from '../store/ledger/touches';
import type { AnswerRow, SoreSpotWithState, TouchRow } from '../store/rows';
import { toAnswerViews } from './answerViews';

export interface NumberRequest {
  kind: NumberKind;
  world: World;
  followUpId?: string;
}

async function soreSpotsOf(request: NumberRequest): Promise<SoreSpotWithState[]> {
  if (!request.followUpId)
    return listSoreSpots({ world: request.world, states: ['open', 'proposed'] });
  const roles = await listRolesOfWorkItems([request.followUpId]);
  return findSoreSpots([...new Set(roles.map((role) => role.soreSpotId))]);
}

const answerKey = (row: { soreSpotId: string; changeKey: string }): string =>
  `${row.soreSpotId}|${row.changeKey}`;

export async function readNumberRows(request: NumberRequest): Promise<NumberRows> {
  const soreSpots = await soreSpotsOf(request);
  const ids = soreSpots.map((soreSpot) => soreSpot.id);
  const [touches, answers] = await Promise.all([
    touchesSince(ids, windowStart(new Date()).toISOString()),
    currentAnswers(ids),
  ]);
  const views = await toAnswerViews(answers);
  const answerOf = new Map(answers.map((answer: AnswerRow) => [answerKey(answer), answer]));
  const incidentKeyOf = new Map(soreSpots.map((soreSpot) => [soreSpot.id, soreSpot.incidentKey]));
  const rows = touches
    .map((touch: TouchRow): TouchView => {
      const answer = answerOf.get(answerKey(touch));
      const view = answer ? views.get(answer.id) : undefined;
      return {
        id: touch.id,
        at: touch.at,
        actorKind: touch.actorKind,
        workItem: touch.workItemId
          ? { id: touch.workItemId, key: touch.workItemKey ?? '', title: touch.workItemTitle ?? '' }
          : undefined,
        incidentKey: incidentKeyOf.get(touch.soreSpotId) ?? '',
        place: touch.place,
        answer: view
          ? { kind: view.kind, line: view.line, unconfirmed: view.unconfirmed }
          : undefined,
      };
    })
    .filter((row) => request.kind === 'run_into' || row.answer?.kind === 'plan_changed')
    .sort((a, b) => b.at.localeCompare(a.at));
  return { kind: request.kind, followUpId: request.followUpId, rows };
}
