/** What the question tools say back to an agent: counted facts, each naming its source. */
import {
  age,
  formatDate,
  incidentDate,
  incidentTitle,
  personName,
  plural,
  times,
} from '../../shared/format';
import type { BoardView } from '../../shared/views/board';
import type { FollowUpPressure, WaitingItem } from '../../shared/views/pressure';
import type { ReviewView } from '../../shared/views/review';
import type { GivenAnswer } from '../services/answers';
import type { FixFilesResult } from '../services/fixFiles';
import { askedPlaces, matchedByTitle } from '../../shared/pressureWords';
import { answerStatusLine } from '../../shared/verdictWords';
import { ANSWER_WORD, EMPTY, LABEL, STATE_WORD } from '../../shared/words';
import { sampleNoteOf } from '../../shared/sampleWorldWords';
import type { World } from '../../shared/domain';
import type { SampleWorldId } from '../../shared/views/start';

const NEVER_SAFE =
  'Sore Spot never says that code is safe. It reports what recorded incidents left unfinished.';

/** Sample records say which sample world they belong to: the invented one or the replay. */
const worldNote = (world: World, sampleWorld: SampleWorldId | undefined): string[] =>
  world === 'sample' ? [sampleNoteOf(sampleWorld)] : [];

/** The first line of a list: whose records it read, so an agent never mixes them up. */
export const recordsLine = (world: World, sampleWorld: SampleWorldId | undefined): string =>
  world === 'sample'
    ? `From the loaded sample${sampleWorld === 'wikimedia' ? ": Wikimedia's public record, replayed" : sampleWorld === 'fernhill' ? ': Fernhill, an invented company' : ''}, not this site's own records.`
    : "From this site's own records.";

/** For an agent, a proposed sore spot is named as such: it is a quiet note, not yet a card. */
const agentState = (state: ReviewView['state']): string =>
  state === 'proposed' ? 'Proposed, not yet reviewed by its owner' : STATE_WORD[state];

const cameBackPart = (row: FollowUpPressure): string =>
  row.cameBack
    ? `its incident came back ${times(row.cameBack)} since it opened (${matchedByTitle(row.cameBackAlertLike)}), `
    : '';

function pressureLine(row: FollowUpPressure): string {
  const owner = row.owner ? `owner ${personName(row.owner)}` : LABEL.noOwner;
  const label = row.priorityName ? `, labelled ${row.priorityName}` : '';
  const asks =
    row.agentsMustAskIn > 0
      ? ` Agents must ask a person before changing its ${askedPlaces(row)}.`
      : '';
  const state = row.declined
    ? ' Closed without being done.'
    : row.proposedOnly
      ? ' Its sore spot is not yet reviewed.'
      : '';
  return (
    `${row.rank}. ${row.followUp.key} ${row.followUp.title}: open ${age(row.ageDays)}, ${owner}${label}. ` +
    `Shared by ${plural(row.incidents, 'incident')}, ${cameBackPart(row)}${plural(row.workWaiting, 'work item')} waiting, ` +
    `hit ${times(row.runInto)} in the last 30 days by ${plural(row.byPeople, 'person', 'people')} and ` +
    `${plural(row.byAgents, 'agent')}, ${plural(row.plansChanged, 'plan')} changed.${asks}${state}`
  );
}

export function renderPressure(board: BoardView): string {
  const from = recordsLine(board.world, board.sampleWorld);
  if (board.hurtsMost.length === 0) return [from, EMPTY.hurtsMost, NEVER_SAFE].join('\n');
  return [
    from,
    'Unfinished follow-ups, ranked by what they cost. The rule: incidents that share it, then incidents of the same kind that came back after it opened, then work waiting, then times hit in the last 30 days, then age.',
    ...board.hurtsMost.map(pressureLine),
    ...worldNote(board.world, board.sampleWorld),
  ].join('\n');
}

const waitingLine = (item: WaitingItem): string =>
  `${item.key} ${item.title}: waiting for ${item.waitingFor.key} since ${formatDate(item.since)}.` +
  (item.line ? ` "${item.line}"` : '');

export function renderWaiting(
  items: readonly WaitingItem[],
  board: BoardView,
  followUpKey?: string,
): string {
  const about = followUpKey ? ` for ${followUpKey}` : '';
  const from = recordsLine(board.world, board.sampleWorld);
  if (items.length === 0) return `${from}\nNo work is waiting${about}.`;
  return [
    from,
    `Work waiting${about}:`,
    ...items.map(waitingLine),
    ...worldNote(board.world, board.sampleWorld),
  ].join('\n');
}

export function renderUnfinished(review: ReviewView, sampleWorld?: SampleWorldId): string {
  const followUps = review.roles.filter(
    (role) => role.role === 'follow_up' || role.role === 'possible',
  );
  const lines = followUps.map((role) => {
    const kind =
      role.role === 'possible' ? ' (a possible follow-up, not yet confirmed by the owner)' : '';
    return `${role.workItem.key} ${role.workItem.title}: ${role.verdict ?? role.statusName}${kind}.`;
  });
  return [
    `Sore spot of ${review.incident.key}, ${incidentDate(review.incident)}: ${incidentTitle(review.incident)}. ${agentState(review.state)}.`,
    ...(lines.length ? lines : ['No follow-up is linked to this incident.']),
    `Ask: ${review.team}.`,
    ...worldNote(review.world, sampleWorld),
  ].join('\n');
}

export function renderFixFiles(
  { soreSpot, added, known, silent }: FixFilesResult,
  sampleWorld?: SampleWorldId,
): string {
  const owner = soreSpot.ownerName ?? 'The incident’s owner';
  return [
    added.length
      ? `Reported for ${soreSpot.incidentKey}: ${added.join(', ')}. ${owner} is told on the incident.`
      : `Nothing new for ${soreSpot.incidentKey}.`,
    known.length ? `Already known: ${known.join(', ')}.` : '',
    silent.length ? `Left out, as files that say nothing: ${silent.join(', ')}.` : '',
    'A reported file warns nobody until the incident’s owner approves it at review.',
    ...worldNote(soreSpot.world, sampleWorld),
  ]
    .filter(Boolean)
    .join('\n');
}

/** What answer-sore-spot says back: what was recorded, and whether it counts yet. */
export function renderAnswered(answer: GivenAnswer, workItemKey: string): string {
  const kind = ANSWER_WORD[answer.kind].toLowerCase();
  return [
    `Recorded for ${workItemKey}: ${kind}, by an agent for the person it works for.`,
    answerStatusLine({
      kind: answer.kind,
      unconfirmed: answer.neededConfirmation,
      workItemKey,
      waitingForKey: answer.waitingForKey,
      team: answer.team,
    }),
  ].join('\n');
}
