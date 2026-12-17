/**
 * Where a check stands and where each answer stands, said outright. An agent reads the first
 * line and knows what to do; it never has to infer from a kind word whether an answer counts.
 */
import { formatDate, incidentTitle, personName, plural } from './format';
import type { AnswerView, CardView, CheckResult } from './views/card';
import type { HealingOutcome } from './views/healing';

/** A card that asks for an answer the change has not given. */
const unanswered = (card: CardView): boolean =>
  card.asked !== 'nothing' && card.asked !== 'person_only' && !card.currentAnswer;

/** A card whose answer is given and still needs a person to confirm it. */
const unconfirmed = (card: CardView): boolean => card.currentAnswer?.unconfirmed === true;

/** Every answer asked for is given, and at least one still waits for a person to confirm it. */
export const awaitingConfirmation = (result: CheckResult): boolean =>
  result.outcome === 'answer_needed' &&
  !result.cards.some(unanswered) &&
  result.cards.some(unconfirmed);

function goAhead(result: CheckResult): string {
  const answered = result.cards.filter((card) => card.currentAnswer).length;
  if (answered === 0)
    return 'Result: go ahead. No answer is asked for. Keep what "Watch for" says.';
  if (answered === result.cards.length)
    return 'Result: go ahead. Each sore spot below is answered, and confirmed where a person must confirm.';
  return 'Result: go ahead. Each sore spot below is answered, or asks for no answer.';
}

function answerNeeded(result: CheckResult): string {
  const waiting = result.cards.filter(unconfirmed).length;
  if (awaitingConfirmation(result))
    return `Result: waiting for a person to confirm. ${waiting === 1 ? 'The answer is given.' : 'Every answer is given.'} ${CONFIRM_ALL.agent(result.workItem?.key ?? 'the work item')}`;
  const missing = result.cards.filter(unanswered).length || result.cards.length;
  return `Result: answer needed. ${plural(missing, 'sore spot')} below ${missing === 1 ? 'asks' : 'ask'} for an answer from this change.`;
}

/** The first line of a check an agent receives, for every outcome but "nothing". */
export function verdictLine(result: CheckResult): string {
  switch (result.outcome) {
    case 'note':
      return goAhead(result);
    case 'answer_needed':
      return answerNeeded(result);
    case 'waiting': {
      const key = result.waitingFor?.key ?? 'its follow-up';
      return `Result: waiting. This change waits for ${key} to ship. Do not make it until then, or until its answer changes.`;
    }
    case 'cure':
      return 'Result: this is the follow-up. This work item is the follow-up that heals the sore spot. Nothing more is asked of it.';
    case 'hands_off':
      return 'Result: hands off. An agent may not change this code. Stop. Give this work to the person you work for.';
    default:
      return 'Result: nothing recorded here.';
  }
}

const givenBy = (answer: AnswerView): string =>
  answer.actorKind === 'agent'
    ? `by an agent for ${personName(answer.by)}`
    : `by ${personName(answer.by)}`;

/** What decides whether an answer counts yet. */
export interface AnswerStatus extends Pick<AnswerView, 'kind' | 'confirmedBy' | 'confirmedAt'> {
  unconfirmed: boolean;
  /** The work item the answer is on, where a person confirms it. */
  workItemKey?: string;
  /** For a "waiting" answer: the follow-up the change waits for. */
  waitingForKey?: string;
  /** Whom to ask. */
  team: string;
}

const nextStep = (status: AnswerStatus): string =>
  status.kind === 'waiting'
    ? `This change waits for ${status.waitingForKey ?? 'the follow-up'} to ship.`
    : 'Nothing more is needed for this sore spot.';

/**
 * Whether the answer counts yet, and who must act if it does not. Where a check's text already
 * says once where a person confirms, an unconfirmed answer says only that it is not confirmed.
 */
export function answerStatusLine(status: AnswerStatus, saidOnce = false): string {
  if (status.unconfirmed) {
    if (saidOnce) return 'Not confirmed yet.';
    return `Not confirmed yet. ${CONFIRM_ALL.agent(status.workItemKey ?? 'the work item')} Ask: ${status.team}.`;
  }
  if (status.confirmedBy) {
    const when = status.confirmedAt ? `, ${formatDate(status.confirmedAt)}` : '';
    return `Confirmed by ${personName(status.confirmedBy)}${when}. ${nextStep(status)}`;
  }
  return `No confirmation is needed. ${nextStep(status)}`;
}

/**
 * The answer a change gave for one sore spot, and where it stands, in two lines. A check's text
 * says once, not per card, where a person confirms the answers.
 */
export function answerLines(answer: AnswerView, team: string, workItemKey?: string): string[] {
  const kind = answer.kind.replace('_', ' ');
  const status: AnswerStatus = {
    ...answer,
    team,
    workItemKey: answer.workItem?.key ?? workItemKey,
    waitingForKey: answer.waitingFor?.key,
  };
  return [
    `Answer: ${kind}, given ${givenBy(answer)}, ${formatDate(answer.at)}: "${answer.line}"`,
    answerStatusLine(status, true),
  ];
}

/** The panel's line on a follow-up that counts: deployed, and what that did to its sore spots. */
export function shippedLine(outcome: HealingOutcome | undefined): string {
  const deployed = 'Deployed to production.';
  if (!outcome) return deployed;
  if (outcome.stillOpen.length === 1)
    return `${deployed} Another follow-up of this incident is still open.`;
  if (outcome.stillOpen.length > 1)
    return `${deployed} Other follow-ups of these incidents are still open.`;
  if (outcome.notYetReviewed.length)
    return `${deployed} Its sore spot heals once its incident’s owner reviews it.`;
  if (outcome.healed.length === 1) return `${deployed} Its sore spot healed.`;
  if (outcome.healed.length > 1)
    return `${deployed} Its ${outcome.healed.length} sore spots healed.`;
  return deployed;
}

/** The lozenge and line on a follow-up's own work item, in its three states. */
export const FOLLOW_UP_VERDICT = {
  shipped: 'Shipped',
  doneInJira: 'Done, not deployed',
  doneInJiraLine: 'Done in Jira, not yet deployed to production. The warnings stay until it is.',
  notDeployed: 'Not deployed',
  notDeployedLine:
    'An incident is waiting on this. Deploy it to production and its sore spot heals.',
} as const;

/**
 * Who may confirm an agent's answer. On a site's own records, never the person the agent works
 * for: a second person stands behind it. On sample data that person may, to try the loop alone.
 */
export const CONFIRM_WHO = {
  someoneElse: (name: string | undefined): string =>
    name
      ? `Someone other than ${name} must confirm this: the agent works for them.`
      : 'Someone other than the person this agent works for must confirm this.',
  sampleAlone:
    'Sample data: you can confirm your own agent’s answer to try it alone. On your site’s records someone else must.',
  /** A person answered where their own agent had answered: theirs waits for someone else too. */
  afterOwnAgent:
    'Your answer is recorded. Your agent also answered on this work item, or on this sore spot in the last 30 days, so someone else must confirm your answer before it counts.',
  ownAnswer: (name: string | undefined): string =>
    `Someone other than ${name ?? 'the person who answered'} must confirm this: their agent also answered on this work item, or on this sore spot in the last 30 days.`,
  /** Why the person who answered, or whose agent did, cannot confirm it. */
  notTheirs: (actorKind: 'agent' | 'person', name: string | undefined): string =>
    actorKind === 'person' ? CONFIRM_WHO.ownAnswer(name) : CONFIRM_WHO.someoneElse(name),
} as const;

/**
 * One confirmation per work item: a person confirms every agent answer on it at once, under the
 * same rules as one answer, and each answer is recorded as confirmed by them.
 */
export const CONFIRM_ALL = {
  /** The panel's lozenge while agent answers wait for a person. */
  word: 'To confirm',
  button: (count: number): string =>
    count === 1 ? 'Confirm this answer' : `Confirm ${count} answers`,
  /** What a person stands behind, said before the button. */
  line: (count: number): string =>
    count === 1
      ? 'An agent answered for this work. A named person confirms the answer before the change merges.'
      : `An agent answered ${count} sore spots for this work. A named person confirms the answers, all at once, before the change merges.`,
  /** For an agent: said once, never per card. */
  agent: (key: string): string =>
    `A person confirms the answers on ${key} in Jira, all at once, before this change merges.`,
  done: (count: number, key: string, leftOver: number): string =>
    `Confirmed ${plural(count, 'answer')} on ${key}. ${count === 1 ? 'It now stands' : 'They now stand'} with your name behind ${count === 1 ? 'it' : 'them'}.${leftOver ? ` ${plural(leftOver, 'answer')} ${leftOver === 1 ? 'is' : 'are'} left for someone else: the agent works for you.` : ''}`,
  none: 'There is no answer left to confirm on this work item.',
  changed:
    'The answers on this work item changed since the panel opened. Reload it and confirm again.',
  noRight: 'Confirming an answer needs the right to edit its work item.',
} as const;

/** A title on the panel's one head line stops at a word, before this many characters. */
const HEAD_TITLE = 50;

const shortTitle = (title: string): string => {
  if (title.length <= HEAD_TITLE) return title;
  const cut = title.slice(0, title.lastIndexOf(' ', HEAD_TITLE)).replace(/[\s,;:.·-]+$/, '');
  return `${cut}…`;
};

/** "WMR-6", "A-1, A-2", "A-1, A-2 and 1 more". */
const followUpKeys = (keys: readonly string[]): string =>
  keys.length > 2 ? `${keys.slice(0, 2).join(', ')} and ${keys.length - 2} more` : keys.join(', ');

/**
 * What a card at the panel's width is about, said after the incident's key, on one line: its
 * short title and its open follow-ups. "Varnish redirected every upload… · follow-up WMR-6".
 */
export function cardHeadLine(
  incident: { key: string; title: string },
  openFollowUps: readonly string[],
): string {
  const title = shortTitle(incidentTitle(incident));
  if (openFollowUps.length === 0) return title;
  return `${title} · ${openFollowUpsLine(openFollowUps)}`;
}

/** "follow-ups WMR-14, WMR-11 and 2 more": a card's open follow-ups, under its incident. */
export function openFollowUpsLine(openFollowUps: readonly string[]): string {
  if (openFollowUps.length === 0) return '';
  const word = openFollowUps.length === 1 ? 'follow-up' : 'follow-ups';
  return `${word} ${followUpKeys(openFollowUps)}`;
}
