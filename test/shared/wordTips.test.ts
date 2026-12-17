/**
 * The six product words are each defined where they first appear on a screen: in a mark's
 * tooltip, a row label's tooltip, or one line under a board tab or on Start here.
 */
import { describe, expect, it } from 'vitest';
import { SORE_SPOT_IN_A_LINE } from '../../src/shared/startWords';
import { WORDS_USED } from '../../src/shared/wordsUsed';
import { SENTENCE, STATE_TIP, TAB_LEAD, WORD_TIP } from '../../src/shared/words';

const SAID = [
  ...Object.values(STATE_TIP),
  ...Object.values(WORD_TIP),
  ...Object.values(TAB_LEAD),
  SENTENCE.soreSpotsLead,
  SORE_SPOT_IN_A_LINE,
].join(' ');

describe('the six words, defined on screen', () => {
  it.each(WORDS_USED.words.map((each) => each.word))('%s', (word) => {
    expect(SAID.toLowerCase()).toMatch(new RegExp(`\\b${word.toLowerCase()}\\b`));
  });
  it('a mark’s tooltip says what its state means, and never only repeats its word', () => {
    for (const tip of Object.values(STATE_TIP)) expect(tip.split(' ').length).toBeGreaterThan(5);
  });
});
