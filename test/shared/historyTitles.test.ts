/** A history line beside a state's lozenge says what changed, never the state's word again. */
import { describe, expect, it } from 'vitest';
import { STATE_TITLE, TRANSITION_TITLE } from '../../src/shared/historyWords';
import { STATE_WORD } from '../../src/shared/words';
import { SORE_SPOT_STATES } from '../../src/shared/domain';

describe('a change of state in the history', () => {
  it('never repeats the lozenge’s word as its line ("● Open  Open")', () => {
    for (const state of SORE_SPOT_STATES) {
      expect(STATE_TITLE[state].toLowerCase()).not.toBe(STATE_WORD[state].toLowerCase());
      expect(STATE_TITLE[state].startsWith(`${STATE_WORD[state]}:`)).toBe(false);
    }
  });

  it('a reopened or found-healed sore spot does not start with its state either', () => {
    for (const title of Object.values(TRANSITION_TITLE)) {
      expect(title).not.toMatch(/^(Open|Reopened|Healed)\b/);
    }
  });
});
