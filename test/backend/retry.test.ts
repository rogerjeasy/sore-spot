import { describe, expect, it } from 'vitest';
import {
  isRetryable,
  isSafeToRepeat,
  MAX_ATTEMPTS,
  nextDelay,
  RETRY_BUDGET_MS,
  retryAfterMs,
} from '../../src/backend/jira/retry';

describe('isRetryable: 429 always, 5xx only when repeating is safe', () => {
  it.each([
    [429, 'POST', '/rest/api/3/issue', true],
    [429, 'GET', '/rest/api/3/issue/1', true],
    [503, 'GET', '/rest/api/3/issue/1', true],
    [502, 'PUT', '/rest/api/3/issue/1', true],
    [500, 'DELETE', '/rest/api/3/issueLink/9', true],
    [504, 'POST', '/rest/api/3/search/jql', true],
    [503, 'POST', '/rest/api/3/issue', false],
    [503, 'POST', '/rest/api/3/issue/1/comment', false],
    [400, 'GET', '/rest/api/3/issue/1', false],
    [401, 'GET', '/rest/api/3/issue/1', false],
    [404, 'GET', '/rest/api/3/issue/1', false],
    [501, 'GET', '/rest/api/3/issue/1', false],
  ] as const)('%i on %s %s: %s', (status, method, path, retry) => {
    expect(isRetryable(status, method, path)).toBe(retry);
  });
  it('a search with a query string is still a search', () => {
    expect(isSafeToRepeat('POST', '/rest/api/3/search/jql?x=1')).toBe(true);
    expect(isSafeToRepeat('POST', '/rest/api/3/issue?search=1')).toBe(false);
  });
});

describe('retryAfterMs', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  it.each([
    [null, undefined],
    ['', undefined],
    ['3', 3000],
    ['1.5', 1500],
    ['Tue, 08 Dec 2026 12:00:04 GMT', 4000],
    ['Tue, 08 Dec 2026 11:59:00 GMT', 0],
    ['soon', undefined],
  ])('%j is %j ms', (header, ms) => {
    expect(retryAfterMs(header, now)).toBe(ms);
  });
});

describe('nextDelay: three attempts, inside the budget', () => {
  const base = { status: 429, method: 'GET' as const, path: '/x', waited: 0 };
  it.each([
    ['first retry backs off half a second', { attempt: 1 }, 500],
    ['second retry backs off a second', { attempt: 2 }, 1000],
    ['no fourth attempt', { attempt: MAX_ATTEMPTS }, undefined],
    ['Retry-After is a floor', { attempt: 1, retryAfter: 2000 }, 2000],
    ['a short Retry-After does not shorten the backoff', { attempt: 2, retryAfter: 10 }, 1000],
    [
      'Retry-After past the budget: give up now',
      { attempt: 1, retryAfter: RETRY_BUDGET_MS + 1 },
      undefined,
    ],
    ['budget already spent', { attempt: 2, waited: RETRY_BUDGET_MS - 100 }, undefined],
    ['not retryable', { attempt: 1, status: 403 }, undefined],
    [
      'a create is not repeated after a 500',
      { attempt: 1, status: 500, method: 'POST' as const },
      undefined,
    ],
  ])('%s', (_label, change, delay) => {
    expect(nextDelay({ ...base, ...change })).toBe(delay);
  });
  it('the most a request can wait fits well inside a 25 second resolver', () => {
    expect(RETRY_BUDGET_MS).toBeLessThanOrEqual(10_000);
  });
});
