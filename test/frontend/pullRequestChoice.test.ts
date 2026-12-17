/**
 * When several pull requests of a work item wait, the card asks which one an answer or a
 * confirmation is for, and sends only that choice. With one or none waiting it sends nothing:
 * the server binds to the one that waits.
 */
import { describe, expect, it } from 'vitest';
import { choicesFor, chosenOf, mustChoose } from '../../src/frontend/choosePullRequest';

const SEVERAL = ['acme/app#12', 'acme/app#13'];

describe('choosing the pull request an answer is for', () => {
  it('must choose when several wait, and sends the choice', () => {
    expect(mustChoose(SEVERAL)).toBe(true);
    expect(mustChoose(SEVERAL, 'acme/app#13')).toBe(false);
    expect(chosenOf(SEVERAL, 'acme/app#13')).toEqual({ forPullRequest: 'acme/app#13' });
  });
  it('asks nothing, and sends nothing, when one or none waits', () => {
    expect(mustChoose(undefined)).toBe(false);
    expect(mustChoose(['acme/app#12'])).toBe(false);
    expect(chosenOf(['acme/app#12'], 'acme/app#12')).toEqual({});
    expect(chosenOf(undefined, 'acme/app#12')).toEqual({});
  });
  it('asks no choice for answers each already given for a pull request', () => {
    expect(choicesFor(SEVERAL, [{ pullRequest: 'acme/app#12' }])).toBeUndefined();
    expect(choicesFor(SEVERAL, [{ pullRequest: 'acme/app#12' }, {}])).toEqual(SEVERAL);
  });
});
