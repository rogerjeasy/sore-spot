/**
 * How far a visitor has walked "Start here": read from the ledger and the states of the
 * sore spots, so a step is marked done only when the records say it happened.
 */
import type { DemoStatus, LoopProgress } from '../../shared/views/start';
import { findSoreSpot, findSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { currentAnswers, currentAnswersOfWorkItem } from '../store/ledger/answers';
import type { AnswerRow } from '../store/rows';

const byPerson = (answers: readonly AnswerRow[]): boolean =>
  answers.some((answer) => answer.actorKind === 'person');

/** True when every sore spot this follow-up belongs to has healed. */
async function hasHealed(followUpId: string): Promise<boolean> {
  const roles = await listRolesOfWorkItems([followUpId]);
  const soreSpots = await findSoreSpots([...new Set(roles.map((role) => role.soreSpotId))]);
  return soreSpots.length > 0 && soreSpots.every((soreSpot) => soreSpot.state === 'healed');
}

export async function sampleProgress(status: DemoStatus): Promise<LoopProgress | undefined> {
  if (status.state !== 'ready') return undefined;
  const { change, followUp } = status.records ?? {};
  const [answered, healed] = await Promise.all([
    change ? currentAnswersOfWorkItem(change.id).then(byPerson) : false,
    followUp ? hasHealed(followUp.id) : false,
  ]);
  return { reviewed: true, answered, healed };
}

export async function ownProgress(status: DemoStatus): Promise<LoopProgress | undefined> {
  const soreSpotId = status.records?.soreSpotId;
  if (status.state !== 'ready' || !soreSpotId) return undefined;
  const [soreSpot, answers] = await Promise.all([
    findSoreSpot(soreSpotId),
    currentAnswers([soreSpotId]),
  ]);
  if (!soreSpot) return undefined;
  return {
    reviewed: soreSpot.state !== 'proposed',
    answered: byPerson(answers),
    healed: soreSpot.state === 'healed',
  };
}
