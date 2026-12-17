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

/** The three words every screen uses, one plain sentence each, on Start here. */
export const WORDS_USED = {
  /** As it reads after "Show" or "Hide". */
  fold: 'the words used here',
  words: [
    {
      word: 'Sore spot',
      line: 'Code an incident touched. It stays marked until the incident’s follow-up is deployed to production.',
    },
    {
      word: 'Follow-up',
      line: 'The work item agreed after an incident to remove its cause for good.',
    },
    {
      word: 'Stopgap',
      line: 'The quick fix that holds until the follow-up ships. It must keep working until then.',
    },
  ],
} as const;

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

/** The lozenge on the panel's collapsed header in a work item: the state, in two words. */
export const PANEL_STATUS = {
  open: 'Open sore spot',
  review: 'To review',
  waiting: 'Waiting',
  healed: 'Healed',
} as const;

/** How far into its target a promise is, and how far past it once late. */
export const LATE = {
  week: (week: number, of: number): string => `Week ${week} of ${of}`,
  past: (span: string, weeks: number): string => `${span} past its ${weeks}-week target`,
} as const;

export const STATE_WORD: Record<SoreSpotState, string> = {
  proposed: 'To review',
  open: 'Open',
  healed: 'Healed',
  accepted: 'Accepted',
  retired: 'Retired',
};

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

/** An answer given for fewer places than the change touches now asks again (check.ts). */
export const ANSWER_OUTGROWN =
  'The change now touches more of this code than when it was answered.';

/** The line a quick "the follow-up's fix" answer records when none is typed. */
export const FOLLOW_UP_FIX_LINE = 'This is the follow-up’s fix.';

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
    'Code an incident touched. Every change to it is warned until the incident’s follow-ups are in production.',
  sortedInJira: 'Open the same follow-ups in Jira’s own search, sorted by the two Sore Spot fields',
  /** Sore Spot never says that code without a sore spot is safe. */
  nothingHere: 'No recorded incident has left a sore spot here.',
  notSafe: 'This does not mean the code is safe.',
  couldNotCheck: 'Sore Spot could not check. This is an error, not a clear result.',
  rehearsal: 'Nothing was counted: no work item was named.',
  pathOnly: 'Matched by path only, because no repository was named.',
  countedDisclosure: 'This check is counted, without your name, toward the follow-up’s pressure.',
  noAgentRunning:
    'This is the real output of the same check an agent calls. No agent is running here.',
  noIncidentHere: 'No incident has happened in this file.',
  planningNote:
    'For your information only. This work names a service with a sore spot, and no file of it yet, so nothing is asked and nothing is counted.',
  byHand: 'Deployment recorded by hand',
  testPipeline: 'through the test pipeline',
  historyEvidence: 'Done before Sore Spot was installed; deployment not checked.',
  stopgapMayGo:
    'The follow-up has shipped, so the stopgap is no longer the only protection. It can go.',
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
    'Sore Spot asked Jira for these changes and Jira refused or did not answer. The record behind each one stands. Each change is tried again every day, five tries in all; after that it is given up and stays listed here.',
  repeatsRule:
    'A repeat is a later incident on a file that an earlier sore spot had already marked. Shared services alone do not count.',
  rankingRule:
    'Ranked by a published rule: incidents that share the follow-up, then incidents of the same kind that came back after it opened, then work waiting, then times hit in the last 30 days, then age. No score, and no model.',
  fieldsAreCopies:
    'The two fields in Jira are copies. If a field and this panel disagree, the panel is right.',
  nobodyRanIntoYet:
    'Nothing has hit these yet: counts start when changes are checked. Try Check a change, or connect a coding agent.',
  /** The same, on a site's own records: where hits come from, and the one step that starts them. */
  nobodyHitYetOnSite:
    'Nothing has hit these yet. Hits are counted when a pull request or a coding agent checks a change to their files. Pair GitHub or Bitbucket in Settings; on GitHub, run backfill once to name each fix’s files.',
  noneReviewedYet:
    'None of these has been reviewed yet. Until its incident’s owner approves the words, nobody changing the code is warned. Review one under Sore spots.',
  linkedNotFollowUp:
    'Linked to an incident, but an incident or a monitoring alert itself, so it is not ranked as a follow-up.',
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
