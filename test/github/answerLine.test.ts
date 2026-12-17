/** The answer under a card: its words only when the card may carry them. */
import { describe, expect, it } from 'vitest';
import { answerLine } from '../../github/src/cards.mjs';

describe('answerLine', () => {
  it('quotes the answer’s words', () => {
    expect(answerLine({ kind: 'not_affected', line: 'Comments only', unconfirmed: false })).toEqual(
      ['**Answer given:** Not affected: “Comments only”'],
    );
  });
  it('gives the kind and confirmation alone when a restricted card left the words out', () => {
    expect(
      answerLine({
        kind: 'not_affected',
        line: '',
        unconfirmed: false,
        confirmedOn: '17 December 2026',
      }),
    ).toEqual(['**Answer given:** Not affected (confirmed by a person in Jira, 17 December 2026)']);
  });
});
