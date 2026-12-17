/** Settings saves two ways, so it is two cards whose titles say how each one saves. */
import { describe, expect, it } from 'vitest';
import { SETTINGS_CARDS } from '../../src/shared/pageWords';

describe('the two cards of Settings', () => {
  it('names how each saves', () => {
    expect(SETTINGS_CARDS.rules.title).toBe('Rules (Save below)');
    expect(SETTINGS_CARDS.pullRequest.title).toBe(
      'Pull request check (each change applies at once)',
    );
    expect(SETTINGS_CARDS.rules.save).not.toMatch(/pull request/i);
  });
});
