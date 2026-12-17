/**
 * When several pull requests of a work item wait, the card asks which one an answer or a
 * confirmation is for, and sends only that choice. With one or none waiting it sends nothing:
 * the server binds to the one that waits.
 */
import { describe, expect, it } from 'vitest';
import { choicesFor, chosenOf, forCard, mustChoose } from '../../src/frontend/choosePullRequest';

const SEVERAL = [
  { value: 'c12', label: 'acme/app#12' },
  { value: 'c13', label: 'acme/app#13' },
];
const ONE = [{ value: 'c12', label: 'acme/app#12' }];

describe('choosing the pull request an answer is for', () => {
  it('must choose when several wait, and sends the choice', () => {
    expect(mustChoose(SEVERAL)).toBe(true);
    expect(mustChoose(SEVERAL, 'c13')).toBe(false);
    expect(chosenOf(SEVERAL, 'c13')).toEqual({ forPullRequest: 'c13' });
  });
  it('asks nothing, and sends nothing, when one or none waits', () => {
    expect(mustChoose(undefined)).toBe(false);
    expect(mustChoose(ONE)).toBe(false);
    expect(chosenOf(ONE, 'c12')).toEqual({});
    expect(chosenOf(undefined, 'c12')).toEqual({});
  });
  it('asks no choice for answers each already given for a pull request', () => {
    expect(choicesFor(SEVERAL, [{ pullRequest: 'acme/app#12' }])).toBeUndefined();
    expect(choicesFor(SEVERAL, [{ pullRequest: 'acme/app#12' }, {}])).toEqual(SEVERAL);
  });
  it('a restricted card names no pull request and shows no head, beside a card in full', () => {
    const props = { pullRequests: SEVERAL, heads: { 'acme/app#12': 'abcdef12' } };
    const restricted = forCard({ form: 'restricted' }, props);
    expect(restricted.pullRequests).toEqual([
      { value: 'c12', label: 'Pull request 1' },
      { value: 'c13', label: 'Pull request 2' },
    ]);
    expect(restricted.heads).toBeUndefined();
    expect(forCard({ form: 'full' }, props)).toBe(props);
  });
});
