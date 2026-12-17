/** Settings saves two ways, so it is two cards whose leads say how each one saves. */
import { describe, expect, it } from 'vitest';
import { SETTINGS_CARDS } from '../../src/shared/pageWords';

describe('the two cards of Settings', () => {
  it('names each card plainly, with no instruction in its title', () => {
    expect(SETTINGS_CARDS.rules.title).toBe('Rules');
    expect(SETTINGS_CARDS.pullRequest.title).toBe('Pull request check');
  });
  it('says how each saves, in one word for the button: save', () => {
    expect(SETTINGS_CARDS.rules.button).toBe('Save rules');
    expect(SETTINGS_CARDS.rules.lead).toContain('Save rules');
    expect(SETTINGS_CARDS.pullRequest.lead).toContain('saves as you make it');
    expect(SETTINGS_CARDS.rules.save).not.toMatch(/pull request/i);
  });
});
