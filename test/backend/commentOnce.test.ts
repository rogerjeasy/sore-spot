/**
 * Effects run at least once: a run can write its comment and stop before it is marked done,
 * and the sweep then runs it again. The comment carries its effect's id as a comment property,
 * so the second run finds it and writes nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const jira = vi.hoisted(() => ({
  comments: [] as Array<{ properties?: Array<{ key: string; value: unknown }> }>,
  posts: 0,
  reads: [] as string[],
}));

vi.mock('@forge/api', () => ({
  route: (strings: TemplateStringsArray, ...values: unknown[]) => ({
    value: strings.reduce((text, part, index) => text + part + (values[index] ?? ''), ''),
  }),
}));
vi.mock('../../src/backend/jira/client', () => ({
  jiraGet: async (_as: string, path: { value: string }) => {
    jira.reads.push(path.value);
    return { comments: jira.comments };
  },
  jiraPost: async (_as: string, _path: unknown, body: { properties?: [] }) => {
    jira.posts += 1;
    jira.comments.push({ properties: body.properties });
    return {};
  },
}));

const { addCommentOnce } = await import('../../src/backend/jira/comments');

beforeEach(() => {
  jira.comments = [];
  jira.posts = 0;
  jira.reads = [];
});

describe('addCommentOnce', () => {
  it('writes an effect’s comment once, however often the effect runs', async () => {
    await addCommentOnce('e1', '10', ['Go ahead']);
    await addCommentOnce('e1', '10', ['Go ahead']);
    expect(jira.posts).toBe(1);
    expect(jira.reads[0]).toContain('expand=properties');
  });

  it('writes another effect’s comment', async () => {
    await addCommentOnce('e1', '10', ['Go ahead']);
    await addCommentOnce('e2', '10', ['Go ahead']);
    expect(jira.posts).toBe(2);
  });
});
