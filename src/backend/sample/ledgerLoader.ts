/**
 * The sample world's ledger rows: the changes that ran into a sore spot before the
 * visitor arrives, with their answers and their places on a waiting list.
 */
import { changeKeyOf } from '../services/changes';
import { sampleActorHash } from '../requester';
import { recordAnswer, recordConfirmation } from '../store/ledger/answers';
import { recordTouch } from '../store/ledger/touches';
import { recordWaitingEntry } from '../store/ledger/waiting';
import type { AnswerRow } from '../store/rows';
import type { LoadContext } from './catalogueLoader';
import { recordOf } from './catalogueLoader';
import type { CreatedRecord } from './jiraRecords';
import { refOf } from './jiraRecords';
import type { SampleAnswer, SampleTouch } from './types';

const WORLD = 'sample' as const;
const SURFACE = 'sample' as const;

interface Subject {
  touch: SampleTouch;
  change: CreatedRecord;
  soreSpotId: string;
}

const changeOf = ({ change }: Subject) => ({
  changeKey: changeKeyOf(change.id),
  workItemId: change.id,
  workItemKey: change.key,
});

async function loadAnswer(
  context: LoadContext,
  subject: Subject,
  answer: SampleAnswer,
): Promise<AnswerRow> {
  const { touch } = subject;
  const row = await recordAnswer({
    ...changeOf(subject),
    soreSpotId: subject.soreSpotId,
    kind: answer.kind,
    line: context.localize(answer.line),
    byName: answer.by,
    actorKind: touch.actorKind,
    // After a severe incident a named person stands behind an agent's answer.
    neededConfirmation: touch.actorKind === 'agent',
    followUpId: answer.waitsFor ? recordOf(context, answer.waitsFor).id : undefined,
    surface: SURFACE,
    world: WORLD,
    at: context.clock.at(touch.on, 5),
  });
  if (answer.confirmedBy)
    await recordConfirmation({ answerId: row.id, byName: answer.confirmedBy });
  return row;
}

async function joinWaitingList(
  context: LoadContext,
  subject: Subject,
  answer: AnswerRow,
): Promise<void> {
  if (!answer.followUpId) return;
  await recordWaitingEntry({
    workItemId: subject.change.id,
    workItemKey: subject.change.key,
    workItemTitle: subject.change.issue.title,
    followUpId: answer.followUpId,
    soreSpotId: subject.soreSpotId,
    kind: 'added',
    ref: answer.id,
    line: answer.line,
    world: WORLD,
    at: answer.at,
  });
}

async function loadTouch(context: LoadContext, touch: SampleTouch): Promise<void> {
  const change = recordOf(context, refOf(touch.change));
  for (const incident of touch.incidents) {
    const soreSpotId = context.soreSpotIds.get(incident);
    if (!soreSpotId)
      throw new Error(`The sample world names an incident it does not define: ${incident}`);
    const subject: Subject = { touch, change, soreSpotId };
    await recordTouch({
      ...changeOf(subject),
      soreSpotId,
      workItemTitle: change.issue.title,
      actorKind: touch.actorKind,
      actorHash: sampleActorHash(touch.actor),
      surface: SURFACE,
      place: touch.place,
      world: WORLD,
      at: context.clock.at(touch.on),
    });
    if (!touch.answer) continue;
    const answer = await loadAnswer(context, subject, touch.answer);
    await joinWaitingList(context, subject, answer);
  }
}

export async function loadLedger(context: LoadContext): Promise<void> {
  for (const touch of context.world.touches) await loadTouch(context, touch);
}
