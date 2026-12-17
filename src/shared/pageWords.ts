/** The names of Sore Spot's pages, as the tabs on every page say them. */
export const PAGE_TITLE = {
  start: 'Start here',
  board: 'Follow-ups',
  check: 'Check a change',
  rules: 'Settings',
} as const;

/**
 * Settings saves two ways: the rules with one button, the pull request check on every change.
 * So it is two cards, each titled with how it saves.
 */
export const SETTINGS_CARDS = {
  rules: {
    title: 'Rules (Save below)',
    lead: 'How Sore Spot reads this site’s records, when it asks for an answer, and how far an agent may go alone.',
    save: 'Saves the five sections above, together.',
  },
  pullRequest: {
    title: 'Pull request check (each change applies at once)',
    lead: 'Pairing a code host, and each repository’s choices. Nothing here waits for Save.',
  },
} as const;
