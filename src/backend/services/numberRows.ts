/**
 * The rows behind a number. Every number on the board and the panel opens the changes
 * and answers it counts. Rows show work items and answers, never a list of people.
 */
import { windowStart } from '../../core/pressure';
import type { World } from '../../shared/domain';
import { realDate } from '../../shared/replay';
import type { NumberKind, NumberRows } from '../../shared/views/board';
import type { TouchRow as TouchView } from '../../shared/views/pressure';
import { findSoreSpots, listSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { currentAnswers } from '../store/ledger/answers';
import { touchesSince } from '../store/ledger/touches';
import type { AnswerRow, SoreSpotWithState, TouchRow } from '../store/rows';
import { replayDatesFor } from '../sample/status';
import { toAnswerViews } from './answerViews';

export interface NumberRequest {
  kind: NumberKind;
  world: World;
  followUpId?: string;
}

async function soreSpotsOf(request: NumberRequest): Promise<SoreSpotWithState[]> {
  // The board's own number counts healed sore spots too: a plan that changed last week
  // still happened after the follow-up shipped.
  if (!request.followUpId) return listSoreSpots({ world: request.world });
  const roles = await listRolesOfWorkItems([request.followUpId]);
  return findSoreSpots([...new Set(roles.map((role) => role.soreSpotId))]);
}

const answerKey = (row: { soreSpotId: string; changeKey: string }): string =>
  `${row.soreSpotId}|${row.changeKey}`;

interface Sources {
  answerOf: Map<string, AnswerRow>;
  views: Awaited<ReturnType<typeof toAnswerViews>>;
  incidentKeyOf: Map<string, string>;
}

function toView(touch: TouchRow, sources: Sources): TouchView {
  const answer = sources.answerOf.get(answerKey(touch));
  const view = answer ? sources.views.get(answer.id) : undefined;
  return {
    id: touch.id,
    at: touch.at,
    actorKind: touch.actorKind,
    workItem: touch.workItemId
      ? { id: touch.workItemId, key: touch.workItemKey ?? '', title: touch.workItemTitle ?? '' }
      : undefined,
    incidentKey: sources.incidentKeyOf.get(touch.soreSpotId) ?? '',
    place: touch.place,
    fromHistory: touch.surface === 'history' || undefined,
    answer: view ? { kind: view.kind, line: view.line, unconfirmed: view.unconfirmed } : undefined,
  };
}

/**
 * One change is one row, however many sore spots it touched: two incidents that share a
 * cause are named together on the row of the change that ran into both.
 */
function oneRowPerChange(touches: readonly TouchRow[], sources: Sources): TouchView[] {
  const rows = new Map<string, TouchView>();
  for (const touch of touches) {
    const view = toView(touch, sources);
    const known = rows.get(touch.changeKey);
    if (!known) rows.set(touch.changeKey, view);
    else if (!known.incidentKey.split(', ').includes(view.incidentKey)) {
      rows.set(touch.changeKey, {
        ...known,
        incidentKey: `${known.incidentKey}, ${view.incidentKey}`,
        answer: known.answer ?? view.answer,
      });
    }
  }
  return [...rows.values()];
}

export async function readNumberRows(request: NumberRequest): Promise<NumberRows> {
  const clock = await replayDatesFor(request.world);
  const soreSpots = await soreSpotsOf(request);
  const ids = soreSpots.map((soreSpot) => soreSpot.id);
  const [touches, answers] = await Promise.all([
    touchesSince(ids, windowStart(new Date()).toISOString()),
    currentAnswers(ids),
  ]);
  const sources: Sources = {
    views: await toAnswerViews(answers),
    answerOf: new Map(answers.map((answer) => [answerKey(answer), answer])),
    incidentKeyOf: new Map(soreSpots.map((soreSpot) => [soreSpot.id, soreSpot.incidentKey])),
  };
  const newestFirst = [...touches].sort((a, b) => b.at.localeCompare(a.at));
  const rows = oneRowPerChange(newestFirst, sources).filter(
    (row) => request.kind === 'run_into' || row.answer?.kind === 'plan_changed',
  );
  return {
    kind: request.kind,
    followUpId: request.followUpId,
    rows: rows.map((row) => ({ ...row, at: realDate(row.at, clock) })),
  };
}
