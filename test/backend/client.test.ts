import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const requestJira = vi.fn();
vi.mock('@forge/api', () => ({
  default: { asApp: () => ({ requestJira }), asUser: () => ({ requestJira }) },
  route: (strings: TemplateStringsArray, ...values: unknown[]) => ({
    value: strings.reduce((text, part, index) => text + part + (values[index] ?? ''), ''),
  }),
}));

const { jiraGet, jiraPost, JiraError } = await import('../../src/backend/jira/client');
const { route } = await import('@forge/api');

const reply = (status: number, body = '{}', headers: Record<string, string> = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => body,
  headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
});

beforeEach(() => {
  requestJira.mockReset();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe('the one door to Jira retries when Jira is busy', () => {
  it('sends a read again after a 429, honouring Retry-After', async () => {
    requestJira
      .mockResolvedValueOnce(reply(429, '', { 'retry-after': '2' }))
      .mockResolvedValueOnce(reply(200, '{"id":"1"}'));
    const read = jiraGet<{ id: string }>('app', route`/rest/api/3/issue/1`);
    await vi.advanceTimersByTimeAsync(1999);
    expect(requestJira).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(read).resolves.toEqual({ id: '1' });
    expect(requestJira).toHaveBeenCalledTimes(2);
  });

  it('gives up after three attempts and reports the status', async () => {
    requestJira.mockResolvedValue(reply(503, 'down'));
    const read = jiraGet('app', route`/rest/api/3/issue/1`);
    const outcome = read.catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    const error = await outcome;
    expect(error).toBeInstanceOf(JiraError);
    expect((error as InstanceType<typeof JiraError>).status).toBe(503);
    expect(requestJira).toHaveBeenCalledTimes(3);
  });

  it('never sends a comment twice after a server error', async () => {
    requestJira.mockResolvedValue(reply(500, 'oops'));
    await expect(jiraPost('app', route`/rest/api/3/issue/1/comment`, {})).rejects.toBeInstanceOf(
      JiraError,
    );
    expect(requestJira).toHaveBeenCalledTimes(1);
  });

  it('does not retry a refusal', async () => {
    requestJira.mockResolvedValue(reply(403, 'no'));
    await expect(jiraGet('user', route`/rest/api/3/issue/1`)).rejects.toMatchObject({
      forbidden: true,
    });
    expect(requestJira).toHaveBeenCalledTimes(1);
  });
});
