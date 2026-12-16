/**
 * The check, as text for an agent. One renderer for the tool and for "What an agent
 * receives" on the Check a change screen, so the two are the same words by construction.
 * Sore Spot gives the facts and asks for an answer. It does not tell the agent what to do.
 */
import { asSentence, days, formatDate, personName, plural, times } from './format';
import type { CardView, CheckResult, FollowUpLine } from './views/card';
import { ASKED_WORD, EMPTY, LABEL, OUTCOME_WORD, SENTENCE } from './words';
import { matchedLine } from './placeWords';
import { acceptedLine } from './pressureWords';
import { HEALED, healedBeforeLine, healedNoteLine } from './healingWords';
import { sampleNoteOf } from './sampleWorldWords';

const RESULT_WORD: Record<CheckResult['outcome'], string> = {
  nothing: 'nothing recorded here',
  note: 'note',
  answer_needed: 'answer needed',
  waiting: 'waiting',
  cure: 'this is the cure',
  hands_off: 'hands off: an agent may not change this code',
};

/** A note asks nothing: the agent carries on. Trial 1 showed agents stopping on notes. */
const AGENT_GO_AHEAD = 'Do the work you were asked for, keeping what "Watch for" says.';

/** Trial 1 showed agents answering "waiting" to safe work; the card exists so work is done safely. */
const AGENT_KEEP_AND_DO =
  'Most changes can keep the protection: do the work, keep the stopgap working, and answer not affected or plan changed. Answer waiting only if the work cannot be done without removing or weakening the protection.';

const ownerOf = (line: FollowUpLine): string =>
  line.owner ? `owner ${personName(line.owner)}` : LABEL.noOwner;

function stillOpenLine(line: FollowUpLine): string {
  const pressure = `Run into ${times(line.runInto)} in the last 30 days, ${plural(line.waiting, 'task')} waiting`;
  const state = line.doneInJira
    ? 'done in Jira but not yet deployed to production'
    : `open ${days(line.ageDays)}`;
  return `Still open: ${line.key} ${line.title}, ${state}, ${ownerOf(line)}. ${pressure}.`;
}

function restrictedLines(card: CardView): string[] {
  return [asSentence(LABEL.restrictedTitle), `Ask: ${card.team}.`];
}

function storyLines(card: CardView): string[] {
  const story = card.story;
  if (!story) return restrictedLines(card);
  const { incident } = story;
  const lines = [
    `Sore spot: ${incident.key}, ${formatDate(incident.occurredAt)}. ${asSentence(incident.title)}`,
  ];
  if (story.whyHere) {
    lines.push(
      `Same cause as this place. ${SENTENCE.noIncidentHere} ${asSentence(story.whyHere.reason)}`,
    );
  }
  if (story.whatHappened) lines.push(`What happened: ${asSentence(story.whatHappened)}`);
  if (story.watchFor) lines.push(`Watch for: ${asSentence(story.watchFor)}`);
  if (story.healedBefore) lines.push(healedBeforeLine(story.healedBefore));
  if (story.accepted) lines.push(`${LABEL.accepted}: ${acceptedLine(story.accepted)}`);
  if (story.servicesOnly)
    lines.push('No file was named: this sore spot sits on the affected services only.');
  if (story.stopgap)
    lines.push(
      `Stopgap, the only protection until the follow-up ships: ${asSentence(story.stopgap)}`,
    );
  lines.push(...story.stillOpen.map(stillOpenLine));
  lines.push(`Ask: ${card.team}.`);
  return lines;
}

function answerLines(card: CardView): string[] {
  // Hands off holds whatever answer the change already has: only a person may change this code.
  if (card.asked === 'person_only')
    return [
      ASKED_WORD.person_only,
      'Do not edit these places. Tell the person you work for, and stop here.',
    ];
  const answer = card.currentAnswer;
  if (answer) {
    const state = answer.unconfirmed
      ? ' It is unconfirmed: a person must confirm it.'
      : answer.confirmedBy
        ? ` Confirmed by ${personName(answer.confirmedBy)}.`
        : '';
    return [`Current answer: ${answer.kind.replace('_', ' ')}. "${answer.line}"${state}`];
  }
  if (card.asked === 'nothing') return [ASKED_WORD.nothing, AGENT_GO_AHEAD];
  return [
    ASKED_WORD[card.asked],
    'Answer with one of: not affected, plan changed, waiting. Give one line saying why.',
    AGENT_KEEP_AND_DO,
  ];
}

/** What a card says, without what is asked: shared with the pull request check. */
export function cardStoryLines(card: CardView): string[] {
  const state = card.state === 'proposed' ? 'Proposed, not yet reviewed by its owner.' : '';
  const places = card.places.length ? `Matched: ${matchedLine(card.places)}.` : '';
  return [...[state, places].filter(Boolean), ...storyLines(card)];
}

function cardLines(card: CardView): string[] {
  return [`--- sore spot id: ${card.soreSpotId}`, ...cardStoryLines(card), ...answerLines(card)];
}

function closingLines(result: CheckResult): string[] {
  const lines: string[] = [];
  if (result.moreCount > 0)
    lines.push(`${plural(result.moreCount, 'more sore spot')} matched and are not shown.`);
  if (result.matchedByPathOnly) lines.push(SENTENCE.pathOnly);
  if (result.rehearsal) lines.push(SENTENCE.rehearsal);
  if (result.sample) lines.push(sampleNoteOf(result.sample.world));
  return lines;
}

/** Healed sore spots on the same places: asking nothing, so the cleanup can rest on a record. */
const healedLines = (result: CheckResult): string[] => (result.healed ?? []).map(healedNoteLine);

function nothingOpenLines(result: CheckResult): string[] {
  const healed = healedLines(result);
  if (healed.length === 0) return [`Result: ${EMPTY.check}`, ...closingLines(result)];
  return [`Result: ${HEALED.result}`, ...healed, HEALED.nothingOpen, ...closingLines(result)];
}

/** Renders a check result exactly as an agent receives it. */
export function renderForAgent(result: CheckResult): string {
  if (result.outcome === 'nothing') return nothingOpenLines(result).join('\n');
  const head = [`Result: ${RESULT_WORD[result.outcome]}.`];
  if (result.outcome === 'hands_off')
    head.push('Stop. Give this work to the person you work for. Do not edit these places.');
  if (result.outcome === 'cure' && result.cureFor) {
    head.push(`This work item is the follow-up that heals the sore spot. Nothing is asked of it.`);
  }
  if (result.waitingFor) head.push(`${OUTCOME_WORD.waiting} for ${result.waitingFor.key}.`);
  return [
    ...head,
    ...result.cards.flatMap(cardLines),
    ...healedLines(result),
    ...closingLines(result),
  ].join('\n');
}
