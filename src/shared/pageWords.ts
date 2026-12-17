/** The names of Sore Spot's pages, as the tabs on every page say them. */
export const PAGE_TITLE = {
  start: 'Start here',
  board: 'Follow-ups',
  check: 'Check a change',
  rules: 'Settings',
} as const;

/**
 * Settings saves two ways: the rules with one button, the pull request check on every change.
 * So it is two cards, each named plainly, each lead saying how it saves.
 */
export const SETTINGS_CARDS = {
  rules: {
    title: 'Rules',
    lead: 'How Sore Spot reads this site’s records, when it asks for an answer, and how far an agent may go alone. Changes wait for Save rules, under the five sections.',
    button: 'Save rules',
    save: 'Saves all five sections at once.',
  },
  pullRequest: {
    title: 'Pull request check',
    lead: 'Pairing a code host, and each repository’s choices. Each change here saves as you make it.',
  },
} as const;
