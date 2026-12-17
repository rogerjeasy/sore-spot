/** The six words of every screen, said the same on Start here and in docs/features.md. */

/** The six words every screen uses, one sentence each, on Start here and in docs ("Words"). */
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
    {
      word: 'Hit',
      line: 'A change, by a person or an agent, checked against a sore spot’s files. Hits rank the follow-ups.',
    },
    {
      word: 'Review',
      line: 'A person reviews a new sore spot’s words, and approves the files a fix changed, before either warns anyone.',
    },
    {
      word: 'Healed',
      line: 'The follow-up is deployed to production, so its sore spot stops warning.',
    },
  ],
} as const;
