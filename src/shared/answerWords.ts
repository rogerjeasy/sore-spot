/** The words for what an answer is given for, and for the follow-up's own quick answer. */

/** An answer given for less than the change touches now asks again (check.ts). */
export const ANSWER_OUTGROWN =
  'The change now touches more of this code than when it was answered.';

/** An answer given for another pull request of the same work item asks again (check.ts). */
export const ANSWER_OTHER_PULL_REQUEST = 'This is a different pull request from the one answered.';

/**
 * An answer given while no pull request waited stands only for checks of none: a pull request's
 * check asks for one given for it, and one given after the pull request's own takes that back
 * (check.ts).
 */
export const ANSWER_NO_PULL_REQUEST =
  'The newest answer was given in Jira while no pull request waited: answer it for this pull request.';

/** An agent's pull request with new commits since its answer was confirmed asks again. */
export const ANSWER_NEW_COMMITS =
  'New commits since this answer was confirmed: a person confirms again.';

/** An answer whose card no longer shows what the change touches now is refused. */
export const ANSWER_STALE =
  'The change touches other code than the card you answered showed. Look at the card again and answer it.';

/** What an answer was given for, for the person who confirms it: "Covers: a.pp, b.pp". */
export const coversLine = (names: readonly string[]): string => `Covers: ${names.join(', ')}`;

/** The line a quick "the follow-up's fix" answer records when none is typed. */
export const FOLLOW_UP_FIX_LINE = 'This is the follow-up’s fix.';

/**
 * Several pull requests of one work item may wait for an answer at once: the answer, or the
 * confirmation, says which one it is for (services/pullRequestBinding.ts).
 */
export const PULL_REQUEST_CHOICE = {
  question: 'Which pull request is this for?',
  /** Names none: the viewer may be shown only restricted cards. */
  choose: 'Several pull requests wait on this work item. Choose the one this is for.',
  /** A waiting pull request on a restricted card, by number, never by name. */
  numbered: (index: number): string => `Pull request ${index + 1}`,
  gone: 'The pull request you chose no longer waits for an answer. Reload the work item and try again.',
  unread: 'Could not read which pull request waits; try again.',
  /** A confirmation never moves an answer to another pull request than it was given for. */
  boundElsewhere:
    'An answer here was given for another pull request than the one you chose. Confirm it without choosing, and it stands for the pull request it was given for.',
  /** The waiting pull request moved on while the person read the card (pullRequestBinding.ts). */
  newCommits: 'New commits arrived since you opened this; look again.',
  /** On a screen: the head commit a waiting pull request is at, short. */
  waitsAt: (pullRequest: string, headSha: string): string =>
    `${pullRequest} is at commit ${headSha.slice(0, 7)}.`,
  /** Confirming an answer again at the head its pull request is at now. */
  confirmAgain: (headSha: string): string =>
    `Confirm again at the current head (${headSha.slice(0, 7)})`,
  /** On the card: the pull request an answer was given for. */
  givenFor: (pullRequest: string): string => `Given for pull request ${pullRequest}.`,
  /** A pull request check whose wait could not be kept fails (checkAnswers.ts). */
  notKept:
    'Sore Spot could not keep that this pull request waits for an answer. Run the check again.',
};
