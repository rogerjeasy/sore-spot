/** What the question tools say back to an agent: counted facts, each naming its source. */
import { days, formatDate, personName, plural, times } from '../../shared/format';
import type { BoardView } from '../../shared/views/board';
import type { FollowUpPressure, WaitingItem } from '../../shared/views/pressure';
import type { ReviewView } from '../../shared/views/review';
import type { FixFilesResult } from '../services/fixFiles';
import { EMPTY, LABEL, STATE_WORD } from '../../shared/words';

const SAMPLE_NOTE = 'These are sample data: Fernhill Tickets is an invented company.';
const NEVER_SAFE =
  'Sore Spot never says that code is safe. It reports what recorded incidents left unfinished.';

const worldNote = (world: BoardView['world']): string[] =>
  world === 'sample' ? [SAMPLE_NOTE] : [];

const cameBackPart = (row: FollowUpPressure): string =>
  row.cameBack ? `its incident came back ${times(row.cameBack)} since it opened, ` : '';

function pressureLine(row: FollowUpPressure): string {
  const owner = row.owner ? `owner ${personName(row.owner)}` : LABEL.noOwner;
  const label = row.priorityName ? `, labelled ${row.priorityName}` : '';
  const asks =
    row.agentsMustAskIn > 0
      ? ` Agents must ask a person in ${plural(row.agentsMustAskIn, 'place')}.`
      : '';
  const state = row.declined
    ? ' Closed without being done.'
    : row.proposedOnly
      ? ' Its sore spot is not yet reviewed.'
      : '';
  return (
    `${row.rank}. ${row.followUp.key} ${row.followUp.title}: open ${days(row.ageDays)}, ${owner}${label}. ` +
    `Shared by ${plural(row.incidents, 'incident')}, ${cameBackPart(row)}${plural(row.workWaiting, 'work item')} waiting, ` +
    `run into ${times(row.runInto)} in the last 30 days by ${plural(row.byPeople, 'person', 'people')} and ` +
    `${plural(row.byAgents, 'agent')}, ${plural(row.plansChanged, 'plan')} changed.${asks}${state}`
  );
}

export function renderPressure(board: BoardView): string {
  if (board.hurtsMost.length === 0) return [EMPTY.hurtsMost, NEVER_SAFE].join('\n');
  return [
    'Unfinished follow-ups, ranked by pressure. The rule: incidents that share it, then incidents of the same kind that came back after it opened, then work waiting, then times run into in the last 30 days, then age.',
    ...board.hurtsMost.map(pressureLine),
    ...worldNote(board.world),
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
  if (items.length === 0) return `No work is waiting${about}.`;
  return [`Work waiting${about}:`, ...items.map(waitingLine), ...worldNote(board.world)].join('\n');
}

export function renderUnfinished(review: ReviewView): string {
  const followUps = review.roles.filter(
    (role) => role.role === 'follow_up' || role.role === 'possible',
  );
  const lines = followUps.map((role) => {
    const kind =
      role.role === 'possible' ? ' (a possible follow-up, not yet confirmed by the owner)' : '';
    return `${role.workItem.key} ${role.workItem.title}: ${role.verdict ?? role.statusName}${kind}.`;
  });
  return [
    `Sore spot of ${review.incident.key}, ${formatDate(review.incident.occurredAt)}: ${review.incident.title}. ${STATE_WORD[review.state]}.`,
    ...(lines.length ? lines : ['No follow-up is linked to this incident.']),
    `Ask: ${review.team}.`,
    ...worldNote(review.world),
  ].join('\n');
}

export function renderFixFiles({ soreSpot, added, known, silent }: FixFilesResult): string {
  const owner = soreSpot.ownerName ?? 'The incident’s owner';
  return [
    added.length
      ? `Reported for ${soreSpot.incidentKey}: ${added.join(', ')}. ${owner} is told on the incident.`
      : `Nothing new for ${soreSpot.incidentKey}.`,
    known.length ? `Already known: ${known.join(', ')}.` : '',
    silent.length ? `Left out, as files that say nothing: ${silent.join(', ')}.` : '',
    'A reported file warns nobody until the incident’s owner approves it at review.',
    ...(soreSpot.world === 'sample' ? [SAMPLE_NOTE] : []),
  ]
    .filter(Boolean)
    .join('\n');
}
