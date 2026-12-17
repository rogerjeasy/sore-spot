/**
 * The check, as text for an agent. One renderer for the tool and for "What an agent
 * receives" on the Check a change screen, so the two are the same words by construction.
 * Sore Spot gives the facts and asks for an answer. It does not tell the agent what to do.
 */
import { age, asSentence, incidentDate, incidentTitle, personName, plural, times } from './format';
import type { CardStory, CardView, CheckResult, FollowUpLine } from './views/card';
import {
  ANSWER_NEW_COMMITS,
  ANSWER_NO_PULL_REQUEST,
  ANSWER_OTHER_PULL_REQUEST,
  ANSWER_OUTGROWN,
} from './answerWords';
import { ASKED_WORD, EMPTY, LABEL, SENTENCE } from './words';
import { answerLines, awaitingConfirmation, CONFIRM_ALL, verdictLine } from './verdictWords';
import { matchedLine } from './placeWords';
import { acceptedLine, acceptedUnnamed } from './pressureWords';
import { HEALED, healedBeforeLine, healedNoteLine } from './healingWords';
import { sampleNoteOf } from './sampleWorldWords';
import { hiddenFollowUpsLine, publicCardLines } from './cardWords';

/** A note asks nothing: the agent carries on. Trial 1 showed agents stopping on notes. */
const AGENT_GO_AHEAD = 'Do the work you were asked for, keeping what "Watch for" says.';

/** Trial 1 showed agents answering "waiting" to safe work; the card exists so work is done safely. */
const AGENT_KEEP_AND_DO =
  'Most changes can keep the protection: do the work, keep the stopgap working, and answer not affected or plan changed. Answer waiting only if the work cannot be done without removing or weakening the protection.';

/** Lines for a pull request say no person's name: a repository may be public. */
export interface StoryOptions {
  named: boolean;
  /**
   * The pull request is in a public repository, so every card arrives without its story:
   * it says why, and which work item to open in Jira, rather than calling the incident
   * restricted. No incident's words are added.
   */
  publicRepository?: { workItemKey?: string };
}
const NAMED: StoryOptions = { named: true };

const ownerOf = (line: FollowUpLine, { named }: StoryOptions): string => {
  if (!line.owner) return LABEL.noOwner;
  return named ? `owner ${personName(line.owner)}` : 'has an owner';
};

function stillOpenLine(line: FollowUpLine, options: StoryOptions = NAMED): string {
  const pressure = `Hit ${times(line.runInto)} in the last 30 days, ${plural(line.waiting, 'task')} waiting`;
  const state = line.doneInJira
    ? 'done in Jira but not yet deployed to production'
    : `open ${age(line.ageDays)}`;
  return `Still open: ${line.key} ${line.title}, ${state}, ${ownerOf(line, options)}. ${pressure}.`;
}

/** The open follow-ups the reader may open, then how many more they may not, unnamed. */
function followUpStoryLines(story: CardStory, options: StoryOptions): string[] {
  const hidden = story.hiddenFollowUps ? [hiddenFollowUpsLine(story.hiddenFollowUps)] : [];
  return [...story.stillOpen.map((line) => stillOpenLine(line, options)), ...hidden];
}

function restrictedLines(card: CardView): string[] {
  return [asSentence(LABEL.restrictedTitle), `Ask: ${card.team}.`];
}

function keptInJiraLines(card: CardView, workItemKey?: string): string[] {
  const open = workItemKey ? [`Open ${workItemKey} in Jira to read them.`] : [];
  return [LABEL.keptInJira, ...publicCardLines(card.inPublic), ...open, `Ask: ${card.team}.`];
}

function storyLines(card: CardView, options: StoryOptions = NAMED): string[] {
  const story = card.story;
  if (!story)
    return options.publicRepository
      ? keptInJiraLines(card, options.publicRepository.workItemKey)
      : restrictedLines(card);
  const { incident } = story;
  const lines = [
    `Sore spot: ${incident.key}, ${incidentDate(incident)}. ${asSentence(incidentTitle(incident))}`,
  ];
  if (story.whyHere) {
    lines.push(
      `Same cause as this code. ${SENTENCE.noIncidentHere} ${asSentence(story.whyHere.reason)}`,
    );
  }
  if (story.whatHappened) lines.push(`What happened: ${asSentence(story.whatHappened)}`);
  if (story.watchFor) lines.push(`Watch for: ${asSentence(story.watchFor)}`);
  if (story.healedBefore) lines.push(healedBeforeLine(story.healedBefore));
  if (story.accepted)
    lines.push(
      `${LABEL.accepted}: ${options.named ? acceptedLine(story.accepted) : acceptedUnnamed(story.accepted)}`,
    );
  if (story.servicesOnly)
    lines.push('No file was named: this sore spot sits on the affected services only.');
  if (story.stopgap)
    lines.push(
      `Stopgap, the only protection until the follow-up ships: ${asSentence(story.stopgap)}`,
    );
  lines.push(...followUpStoryLines(story, options));
  lines.push(`Ask: ${card.team}.`);
  return lines;
}

function askedLines(card: CardView, workItemKey?: string): string[] {
  // Hands off holds whatever answer the change already has: only a person may change this code.
  if (card.asked === 'person_only')
    return [
      ASKED_WORD.person_only,
      'Do not edit this code. Tell the person you work for, and stop here.',
    ];
  const answer = card.currentAnswer;
  if (answer) return answerLines(answer, card.team, workItemKey);
  if (card.asked === 'nothing') return [ASKED_WORD.nothing, AGENT_GO_AHEAD];
  if (card.cure)
    return [
      ASKED_WORD[card.asked],
      'This work item is this sore spot’s own follow-up. Answer follow-up fix if this change is that fix, or not affected or plan changed. Give one line saying why.',
      AGENT_KEEP_AND_DO,
    ];
  return [
    ASKED_WORD[card.asked],
    'Answer with one of: not affected, plan changed, waiting. Give one line saying why.',
    AGENT_KEEP_AND_DO,
  ];
}

/** What a card says, without what is asked: shared with the pull request check. */
export function cardStoryLines(card: CardView, options: StoryOptions = NAMED): string[] {
  const state = card.state === 'proposed' ? 'Proposed, not yet reviewed by its owner.' : '';
  const places = card.places.length ? `Matched: ${matchedLine(card.places)}.` : '';
  const outgrown = card.answerOutgrown
    ? ANSWER_OUTGROWN
    : card.answerOtherPullRequest
      ? ANSWER_OTHER_PULL_REQUEST
      : card.answerNoPullRequest
        ? ANSWER_NO_PULL_REQUEST
        : card.answerNewCommits
          ? ANSWER_NEW_COMMITS
          : '';
  return [...[state, places].filter(Boolean), ...storyLines(card, options), outgrown].filter(
    Boolean,
  );
}

function cardLines(card: CardView, workItemKey?: string): string[] {
  return [
    `--- sore spot id: ${card.soreSpotId}`,
    ...cardStoryLines(card),
    ...askedLines(card, workItemKey),
  ];
}

/**
 * Where a person confirms, said once for the whole check, not on every card. A check that only
 * waits for a confirmation says it in its first line instead.
 */
function confirmLines(result: CheckResult): string[] {
  const unconfirmed = result.cards.some((card) => card.currentAnswer?.unconfirmed);
  if (!unconfirmed || awaitingConfirmation(result)) return [];
  return [CONFIRM_ALL.agent(result.workItem?.key ?? 'the work item')];
}

function closingLines(result: CheckResult): string[] {
  const lines: string[] = [...confirmLines(result)];
  if (result.moreCount > 0)
    lines.push(`${plural(result.moreCount, 'more sore spot')} matched and are not shown.`);
  if (result.matchedByPathOnly) lines.push(SENTENCE.pathOnly);
  if (result.ambiguousRepository) lines.push(SENTENCE.ambiguousRepository);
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
  const workItemKey = result.workItem?.key;
  return [
    verdictLine(result),
    ...result.cards.flatMap((card) => cardLines(card, workItemKey)),
    ...healedLines(result),
    ...closingLines(result),
  ].join('\n');
}
