/**
 * Every word Sore Spot puts on a screen or hands to an agent.
 * Calm words: a card states facts. "Open" is the strongest word used.
 */
import type { AgentLine, AnswerKind, Asked, CheckOutcome, SoreSpotState } from './domain';

export const PRODUCT_NAME = 'Sore Spot';

/** The one definition, said the same way on every page. */
export const DEFINITION =
  'A sore spot is code an incident touched whose follow-up has not shipped yet. Sore Spot warns anyone who changes it, counts each time, and goes quiet when the follow-up is deployed to production.';

/** The promise, in one line: the first thing Start here says. */
export const PROMISE =
  'An incident is over when its follow-up ships. Until then, the code says so.';

/** The loop in three steps, one short line each. */
export const HOW_IT_WORKS = [
  {
    step: 'Warn',
    line: 'Anyone about to change sore code, person or agent, is told what happened there.',
  },
  {
    step: 'Weigh',
    line: 'Each hit is counted against the follow-up, so the one that hurts most rises.',
  },
  {
    step: 'Heal',
    line: 'When the follow-up deploys to production, the warnings stop on their own.',
  },
] as const;

/** How far into its target a promise is, and how far past it once late. */
export const LATE = {
  week: (week: number, of: number): string => `Week ${week} of ${of}`,
  past: (span: string, weeks: number): string => `${span} past its ${weeks}-week target`,
  /** The table's short form, where the open time sits beside it; the tooltip names the target. */
  late: (span: string): string => `${span} late`,
} as const;

export const STATE_WORD: Record<SoreSpotState, string> = {
  proposed: 'To review',
  open: 'Open',
  healed: 'Healed',
  accepted: 'Accepted',
  retired: 'Retired',
};

/** What each state means, said in the mark's tooltip wherever a mark is drawn. */
export const STATE_TIP: Record<SoreSpotState, string> = {
  proposed:
    'Review: its incident’s owner reviews a new sore spot’s words and files before it warns anyone.',
  open: 'Sore spot: code an incident touched. Changes to it are warned until its follow-up is deployed to production.',
  healed: 'Healed: the follow-up is deployed to production, so this sore spot stopped warning.',
  accepted: 'A person accepted the risk until a review date. Nothing is asked until then.',
  retired: 'The code it named is gone or rewritten, so it warns nobody.',
};

/** The product words a row label carries, said on hover (wordsUsed.ts says them in full). */
export const WORD_TIP = {
  followUp: 'Follow-up: the work agreed after an incident to remove its cause for good.',
  stopgap:
    'Stopgap: the quick fix that holds until the follow-up ships. It must keep working until then.',
  hit: 'Hit: a change, by a person or an agent, checked against a sore spot’s files. Hits rank the follow-ups.',
} as const;

/** One line under a board tab, defining the product words it is the first to show. */
export const TAB_LEAD = {
  ranked:
    'A follow-up is the work agreed after an incident to remove its cause. A hit is a change checked against the code that incident touched.',
  healed:
    'Healed: the follow-up is deployed to production, so its sore spot stopped warning. Done in Jira alone is not healed.',
} as const;

/** The ranked table's caption: what its rows are, in rank order. */
export const RANKED_CAPTION = 'Unfinished follow-ups, in rank order';

/** One mark for every state. Shape and word carry the state, never colour alone. */
export const STATE_MARK: Record<SoreSpotState, string> = {
  proposed: '○',
  open: '●',
  healed: '✓',
  accepted: '◐',
  retired: '–',
};

export const ANSWER_WORD: Record<AnswerKind, string> = {
  not_affected: 'Not affected',
  plan_changed: 'Plan changed',
  waiting: 'Waiting',
  follow_up_fix: 'The follow-up’s fix',
};

export const ANSWER_MEANING: Record<AnswerKind, string> = {
  not_affected: 'My change does not weaken what protects against this.',
  plan_changed: 'This warning changed what I was going to do. I changed my plan.',
  waiting: 'This work cannot be done safely until the follow-up ships.',
  follow_up_fix: 'This change is the follow-up’s own fix for this sore spot.',
};

export const OUTCOME_WORD: Record<CheckOutcome, string> = {
  nothing: 'Nothing recorded here',
  note: 'Note',
  answer_needed: 'Answer needed',
  waiting: 'Waiting',
  cure: 'This is the follow-up',
  hands_off: 'Hands off',
};

export const ASKED_WORD: Record<Asked, string> = {
  nothing: 'No answer is asked for.',
  answer: 'An answer is asked for.',
  answer_with_confirmation: 'A person must confirm your answer.',
  person_only: 'Hands off: an agent may not change this code. Give the work to a person.',
};

/** On a rehearsal the card only says what would be asked, and how to answer for real. */
export const rehearsalAskLine = (asked: Asked): string =>
  asked === 'nothing' ? ASKED_WORD.nothing : `${ASKED_WORD[asked]} Name the work item to answer.`;

export const AGENT_LINE_WORD: Record<AgentLine, string> = {
  tell: 'Tell',
  confirm: 'Confirm',
  hands_off: 'Hands off',
};

export const AGENT_LINE_MEANING: Record<AgentLine, string> = {
  tell: 'The agent reads the card, answers, and carries on.',
  confirm:
    'Someone other than the person the agent works for must confirm its answer before the change is merged.',
  hands_off:
    'The agent may not change the code at all. It gives the work to a person, whose own answer is the only one that counts.',
};

export const LABEL = {
  sameCause: 'Same cause',
  accepted: 'Risk accepted',
  whyHere: 'Why here',
  matched: 'Matched',
  whatHappened: 'What happened',
  watchFor: 'Watch for',
  stillOpen: 'Still open',
  done: 'Done',
  also: 'Also',
  ask: 'Ask',
  stopgap: 'Stopgap',
  yourAnswer: 'Your answer',
  runInto: 'Times hit',
  plansChanged: 'Plans changed',
  workWaiting: 'Work waiting',
  plannedInPath: 'Planned work in its path',
  sharedIncidents: 'Incidents that share this follow-up',
  sampleData: 'Sample data',
  noOwner: 'no owner',
  unconfirmed: 'Unconfirmed',
  restrictedTitle: 'A restricted incident left an open sore spot on this code.',
  /** A public repository's pull request is read by anyone: no incident's words go there. */
  keptInJira: 'Details are kept in Jira because this repository is public.',
  safeToRemove: 'Safe to remove',
  healed: 'Healed',
  stillOpenElsewhere: 'Still open',
  notYetReviewed: 'To review',
  toldToGoAhead: 'Told to go ahead',
  stopgapsThatCanGo: 'Stopgaps that can go',
  cleanupTask: 'Cleanup task',
} as const;

export const SENTENCE = {
  soreSpotsLead:
    'A sore spot is code an incident touched. Changes to it are warned until its follow-ups are in production, once its incident’s owner has reviewed it.',
  sortedInJira: 'Open the same follow-ups in Jira’s own search, sorted by the two Sore Spot fields',
  /** Sore Spot never says that code without a sore spot is safe. */
  nothingHere: 'No recorded incident has left a sore spot here.',
  notSafe: 'This does not mean the code is safe.',
  couldNotCheck: 'Sore Spot could not check. This is an error, not a clear result.',
  rehearsal: 'Nothing was counted: no work item was named.',
  pathOnly: 'Matched by path only, because no repository was named.',
  ambiguousRepository:
    'The repository was named without its owner, and more than one owner’s repository of that name has a sore spot at these paths, so all of them are shown. Name the repository as owner/name to narrow this.',
  countedDisclosure: 'This check is counted, without your name, as a hit on the follow-up.',
  noAgentRunning:
    'This is the real output of the same check an agent calls. No agent is running here.',
  noIncidentHere: 'No incident has happened in this file.',
  planningNote:
    'For your information: this work names a service with a sore spot, but no file of it, so nothing is asked or counted.',
  byHand: 'Deployment recorded by hand',
  testPipeline: 'through the test pipeline',
  historyEvidence: 'Done before Sore Spot was installed; deployment not checked.',
  stopgapMayGo: 'The follow-up shipped, so the stopgap can go.',
  healedHeading: 'What shipping it changed',
  stillOpenWhy: 'Another follow-up of this incident is unfinished, so its sore spot stays open.',
  notYetReviewedWhy:
    'Its incident’s owner has not reviewed it yet. Once approved, it heals by the same rule as any other.',
  nothingChangedYet:
    'Nothing has changed yet: no sore spot healed and no work was waiting for this follow-up.',
  nothingNeedsALook:
    'Nothing needs a look: no noisy sore spot, no forgotten file, no change in Jira still pending.',
  noisyRule:
    'Every change that met these sore spots in the last 30 days was answered "not affected", at least five of them. Their files probably reach too far: remove the ones that never matter.',
  staleRule:
    'No change has met these files for 90 days. They may have been renamed or moved; the owner can correct the path or remove the file.',
  pendingRule:
    'Jira refused these changes or did not answer. Sore Spot’s own record stands. Each is tried again a few times, then given up and kept here.',
  repeatsRule:
    'A repeat is a later incident on a file that an earlier sore spot had already marked. Shared services alone do not count.',
  rankingRule:
    'Ranked by one published rule, in order: incidents that share the follow-up, days its incident came back, work waiting on it, hits in 30 days, then age. No score, no model.',
  fieldsAreCopies: 'Jira’s two Sore Spot fields copy these counts.',
  nobodyRanIntoYet:
    'Nothing has hit these yet. Counts start when a change is checked: try Check a change, or connect a coding agent.',
  noneReviewedYet:
    'None of these is reviewed yet, so nobody is warned. Each incident’s owner reviews its sore spot first.',
  linkedNotFollowUp:
    'Linked to an incident, but an incident, a monitoring alert or the post-incident review itself, so it is not ranked as a follow-up.',
  checkFraming:
    'Name the files a change will touch and see exactly what a coding agent is told before it edits them.',
} as const;

/**
 * The panel's one way to check a work item's files. Named here, they are checked in place;
 * the Check page also offers the files Sore Spot already knows.
 */
export const PANEL_CHECK = {
  button: 'Check the files this work changes',
  field: 'Files this work changes',
  placeholder: 'One file path per line',
  submit: 'Check these files',
  onPage: 'Pick from known files instead',
} as const;

/** The button that goes to pairing a code host, wherever a page points there. */
export const PAIR_BUTTON = 'Pair GitHub or Bitbucket';

export const EMPTY = {
  board:
    'No sore spots here yet. Under Start here, load the sample world or make your own incident.',
  hurtsMost: 'Every follow-up from a reviewed incident is deployed.',
  toReview: 'No sore spots are waiting for an owner.',
  open: 'No sore spot is open. One opens when its owner reviews it.',
  waiting:
    'No work is waiting for a follow-up. Work waits here when someone answers “Waiting” on a card.',
  history:
    'No sore spot has healed yet. One heals when its follow-up’s production deployment reaches Jira.',
  repeats: 'No incident has happened again on code an earlier sore spot had marked.',
  check: `${SENTENCE.nothingHere} ${SENTENCE.notSafe}`,
} as const;

/** The two number fields Sore Spot writes onto a follow-up, so the backlog can sort by them. */
export const PRESSURE_FIELD_NAME = {
  runInto: 'Sore Spot: times hit (30 days)',
  workWaiting: 'Sore Spot: work waiting',
} as const;

/**
 * A place read from a deployment's change record: a whole repository, never a file. Like a
 * service, a match on it alone is a note for planning, shown and never counted.
 */
export const REPOSITORY_PLACE = {
  matchedOnly: 'Matched by repository only',
  planningNote:
    'Matched by repository only. A deployment record names this repository, and no file of it, so it is shown for your information only: nothing is asked and nothing is counted.',
  proposedTitle: 'Repositories from deployment records, waiting for you',
  proposedLead:
    'A change record in Jira Service Management deployed the fix or a follow-up from these repositories. No file is named, so once approved a change there is shown a note only, never counted. Name the files below to make it count.',
  approvedLead:
    'Approved repositories: a change there is shown a note, matched by repository only, never counted.',
} as const;
