/**
 * When to ask Jira again. A 429 says Jira did nothing and asks the caller to slow down, so any
 * request is sent again. A 5xx may have happened after Jira acted, so only a request that is
 * safe to repeat is sent again: a read, a PUT or a DELETE, or a search sent as a POST. A
 * comment or a new work item is never sent twice.
 *
 * At most three attempts, and never more waiting than fits a screen call: Forge gives a
 * resolver 25 seconds, so the waits together stay under eight.
 */

export const MAX_ATTEMPTS = 3;
/** All the waiting one request may do, in milliseconds. */
export const RETRY_BUDGET_MS = 8_000;
const BASE_DELAY_MS = 500;
const MAX_DELAY_MS = 4_000;

export type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

const TRANSIENT = new Set([500, 502, 503, 504]);
/** POSTs that only read. */
const READING_POST = [/\/search(\/|$)/, /\/bulkfetch$/];

export function isSafeToRepeat(method: Method, path: string): boolean {
  if (method !== 'POST') return true;
  const pathOnly = path.split('?')[0] ?? '';
  return READING_POST.some((pattern) => pattern.test(pathOnly));
}

export function isRetryable(status: number, method: Method, path: string): boolean {
  if (status === 429) return true;
  return TRANSIENT.has(status) && isSafeToRepeat(method, path);
}

/** Retry-After, in seconds or as an HTTP date, as milliseconds from now. */
export function retryAfterMs(
  header: string | null | undefined,
  now = Date.now(),
): number | undefined {
  const value = header?.trim();
  if (!value) return undefined;
  if (/^\d+(\.\d+)?$/.test(value)) return Math.round(Number(value) * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

export interface RetryInput {
  status: number;
  method: Method;
  path: string;
  /** 1 for the request just answered. */
  attempt: number;
  /** Retry-After, already in milliseconds. */
  retryAfter?: number;
  /** Waited so far for this request. */
  waited: number;
}

/**
 * How long to wait before the next attempt, or undefined to give up now. Jira's Retry-After
 * is honoured as a floor; when it asks for more than the budget left, waiting would only end
 * in a timeout, so the refusal is reported at once.
 */
export function nextDelay(input: RetryInput): number | undefined {
  if (input.attempt >= MAX_ATTEMPTS) return undefined;
  if (!isRetryable(input.status, input.method, input.path)) return undefined;
  const backoff = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (input.attempt - 1));
  const delay = Math.max(backoff, input.retryAfter ?? 0);
  return input.waited + delay > RETRY_BUDGET_MS ? undefined : delay;
}
