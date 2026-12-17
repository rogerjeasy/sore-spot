import { describe, expect, it } from 'vitest';
import { restrictedAnswer } from '../../src/shared/restrictedAnswer';
import type { AnswerView } from '../../src/shared/views/card';

const bound = {
  id: 'a1',
  kind: 'not_affected',
  line: 'No running frontend changes.',
  covers: 'modules/varnish/manifests/instance.pp',
  pullRequest: 'acme/api#12',
} as unknown as AnswerView;

describe('restrictedAnswer: a restricted card never names the pull request', () => {
  it('drops which pull request, what it covers and what it waits for', () => {
    const shown = restrictedAnswer(bound);
    expect(shown.pullRequest).toBeUndefined();
    expect(shown.covers).toBeUndefined();
    expect(JSON.stringify(shown)).not.toContain('acme/api#12');
  });

  it('keeps only that it is bound, so the screen asks no choice', () => {
    const shown = restrictedAnswer(bound);
    expect(shown.boundToPullRequest).toBe(true);
  });

  it('never says the head commit to confirm again at', () => {
    const shown = restrictedAnswer({ ...bound, confirmAgainAt: 'abcdef12' });
    expect(shown.confirmAgainAt).toBeUndefined();
  });

  it('an unbound answer is not marked bound', () => {
    const shown = restrictedAnswer({ ...bound, pullRequest: undefined });
    expect(shown.boundToPullRequest).toBeUndefined();
  });
});
