/**
 * "Hands off" on a pull request whose maker cannot be told (a bot Sore Spot does not know, or
 * commits it cannot read): it is held as an agent's, but it must not be stuck for ever. A person
 * who may edit the incident clears it in Jira: their own answer on a screen carries their
 * confirmation, at the head commit the pull request waits at. An agent still may not answer at
 * "hands off" (answers.ts), and a person who may not edit the incident clears nothing.
 */
import { severityLevel } from '../../core/severity';
import { agentLineAt, isAnswerAsked } from '../../core/threshold';
import type { Actor, Surface } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import type { AnswerView } from '../../shared/views/card';
import { canEdit } from '../jira/viewerReader';
import { recordConfirmation } from '../store/ledger/answers';
import type { AnswerRow, SoreSpotWithState } from '../store/rows';

/** Only an answer given on a screen, read as the person, can carry their confirmation. */
const SCREENS: ReadonlySet<Surface> = new Set(['panel', 'check_screen']);

const isHandsOff = (soreSpot: SoreSpotWithState, settings: EffectiveSettings): boolean => {
  const level = severityLevel(soreSpot, settings.priorityOrder);
  return isAnswerAsked(level, settings) && agentLineAt(level, settings) === 'hands_off';
};

/**
 * After a person's answer at "hands off": when they may edit the incident, their confirmation
 * is recorded with it. True when it was.
 */
export async function confirmHandsOffAnswer(
  answer: AnswerRow,
  soreSpot: SoreSpotWithState,
  actor: Actor,
  settings: EffectiveSettings,
): Promise<boolean> {
  if (actor.kind !== 'person' || !SCREENS.has(answer.surface)) return false;
  if (!isHandsOff(soreSpot, settings) || !(await canEdit(soreSpot.incidentId))) return false;
  await recordConfirmation({
    answerId: answer.id,
    byAccountId: answer.byAccountId,
    byName: answer.byName,
    ...(answer.headSha ? { headSha: answer.headSha } : {}),
  });
  return true;
}

/**
 * On a pull request whose maker cannot be told, at "hands off", an answer counts only once a
 * person who may edit the incident confirmed it; until then it is shown as unconfirmed.
 */
export function heldForClearance(
  answer: AnswerView | undefined,
  needsClearance: boolean,
): AnswerView | undefined {
  if (!answer || !needsClearance || answer.confirmedBy) return answer;
  return { ...answer, unconfirmed: true };
}
