/**
 * A person stands behind the head commit they saw, never one pushed while they read. The screen
 * sends back opaque tokens of the head commits it was shown, which name no pull request; the
 * server refuses when the waiting pull request has
 * moved on, or when the screen sent none while the pull request has one. An answer confirmed at
 * an older head may be confirmed again at the current one, under the same rights.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerRow, ConfirmationRow } from '../../src/backend/store/rows';

const state = vi.hoisted(() => ({
  waiting: [] as Array<{ pullRequest: string; headSha?: string }>,
  answer: undefined as Partial<AnswerRow> | undefined,
  confirmations: [] as Array<Partial<ConfirmationRow>>,
  recorded: [] as Array<Record<string, unknown>>,
  canEdit: true,
}));

vi.mock('../../src/backend/store/support/pullRequests', () => ({
  waitingNotes: async () => state.waiting,
  pullRequestsWaiting: async () => state.waiting.map((each) => each.pullRequest),
}));
vi.mock('../../src/backend/store/ledger/answers', () => ({
  findAnswer: async () => state.answer,
  confirmationsOf: async () => state.confirmations,
  recordConfirmation: async (row: Record<string, unknown>) => {
    state.recorded.push(row);
    return true;
  },
  currentAnswersOfChange: async () => [],
  bindToPullRequest: async () => undefined,
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({ canEdit: async () => state.canEdit }));
const secrets = vi.hoisted(() => new Map<string, unknown>());
vi.mock('@forge/kvs', () => ({
  kvs: {
    getSecret: async (key: string) => secrets.get(key),
    setSecret: async (key: string, value: unknown) => void secrets.set(key, value),
  },
}));

const { bindingOf, confirmationBinding } =
  await import('../../src/backend/services/pullRequestBinding');
const { confirmAgain, confirmAnswer } = await import('../../src/backend/services/confirmations');
const { seenOf } = await import('../../src/backend/surfaces/answerPayload');
const { choiceTokenOf, tokenOf } = await import('../../src/backend/services/seenTokens');
const { PULL_REQUEST_CHOICE } = await import('../../src/shared/answerWords');

const OLD = 'aaaaaaa1';
const NEW = 'bbbbbbb2';
const TOM = { accountId: 'tom', name: 'Tom Okafor' };
const PR = 'acme/app#12';
/** What a screen that showed this head sends back. */
const seenAt = async (headSha: string) => [await tokenOf(PR, headSha)];

beforeEach(() => {
  state.waiting = [{ pullRequest: PR, headSha: NEW }];
  state.answer = {
    id: 'a1',
    workItemId: '10',
    actorKind: 'agent',
    byAccountId: 'ines',
    byName: 'Inès Duarte',
    neededConfirmation: true,
    world: 'real',
    pullRequest: PR,
  };
  state.confirmations = [];
  state.recorded = [];
  state.canEdit = true;
});

describe('an answer given on a screen', () => {
  it('binds at the head the person saw', async () => {
    expect(await bindingOf('10', undefined, await seenAt(NEW))).toEqual({
      pullRequest: PR,
      headSha: NEW,
    });
  });
  it('is refused when new commits arrived since the screen was opened', async () => {
    await expect(bindingOf('10', undefined, await seenAt(OLD))).rejects.toThrow(
      PULL_REQUEST_CHOICE.newCommits,
    );
  });
  it('is refused when the screen sent no head while the pull request has one', async () => {
    await expect(bindingOf('10', undefined, [])).rejects.toThrow(PULL_REQUEST_CHOICE.newCommits);
  });
  it('an agent’s tool, which has no screen, is not asked for one', async () => {
    expect(await bindingOf('10', undefined, undefined)).toMatchObject({ headSha: NEW });
  });
  it('the words', () => {
    expect(PULL_REQUEST_CHOICE.newCommits).toBe(
      'New commits arrived since you opened this; look again.',
    );
  });
});

describe('a confirmation', () => {
  it('records the head the person saw', async () => {
    await confirmAnswer('a1', TOM, undefined, await seenAt(NEW));
    expect(state.recorded[0]).toMatchObject({ answerId: 'a1', headSha: NEW });
  });
  it('is refused, recording nothing, when the pull request moved on', async () => {
    await expect(confirmAnswer('a1', TOM, undefined, await seenAt(OLD))).rejects.toThrow(
      PULL_REQUEST_CHOICE.newCommits,
    );
    await expect(confirmAnswer('a1', TOM, undefined, [])).rejects.toThrow(
      PULL_REQUEST_CHOICE.newCommits,
    );
    expect(state.recorded).toEqual([]);
  });
  it('binding answers checks the head of the pull request they bind to', async () => {
    await expect(
      confirmationBinding('10', [{ id: 'a2' }], undefined, await seenAt(OLD)),
    ).rejects.toThrow(PULL_REQUEST_CHOICE.newCommits);
    const ok = await confirmationBinding('10', [{ id: 'a2' }], undefined, await seenAt(NEW));
    expect(ok.heads.get('a2')).toBe(NEW);
  });
});

describe('confirming again at the current head', () => {
  beforeEach(() => {
    state.confirmations = [{ answerId: 'a1', headSha: OLD, at: '2026-12-01T00:00:00.000Z' }];
  });
  it('records a new confirmation at the head the person saw', async () => {
    await confirmAgain('a1', TOM, await seenAt(NEW));
    expect(state.recorded).toEqual([
      { answerId: 'a1', byAccountId: 'tom', byName: 'Tom Okafor', headSha: NEW },
    ]);
  });
  it('is refused when the pull request moved on again', async () => {
    await expect(confirmAgain('a1', TOM, await seenAt(OLD))).rejects.toThrow(
      PULL_REQUEST_CHOICE.newCommits,
    );
    expect(state.recorded).toEqual([]);
  });
  it('keeps the rights of a first confirmation', async () => {
    await expect(
      confirmAgain('a1', { accountId: 'ines', name: 'Inès Duarte' }, await seenAt(NEW)),
    ).rejects.toThrow();
    state.canEdit = false;
    await expect(confirmAgain('a1', TOM, await seenAt(NEW))).rejects.toThrow(/right to edit/);
    expect(state.recorded).toEqual([]);
  });
  it('is refused for an answer never confirmed, or one already at the current head', async () => {
    state.confirmations = [];
    await expect(confirmAgain('a1', TOM, await seenAt(NEW))).rejects.toThrow();
    state.confirmations = [{ answerId: 'a1', headSha: NEW, at: '2026-12-01T00:00:00.000Z' }];
    await expect(confirmAgain('a1', TOM, await seenAt(NEW))).rejects.toThrow();
    expect(state.recorded).toEqual([]);
  });
});

describe('the head commits a screen sends back', () => {
  it('are tokens that name no pull request, one per pull request and head', async () => {
    const token = await tokenOf(PR, NEW);
    expect(token).toMatch(/^[0-9a-f]{32}$/);
    expect(token).not.toContain('acme');
    expect(await tokenOf(PR, OLD)).not.toBe(token);
    expect(await tokenOf('acme/app#13', NEW)).not.toBe(token);
    expect(await tokenOf(PR, NEW)).toBe(token);
  });
  it('gives each pull request a choice token that names it not, unlike its head token', async () => {
    const choice = await choiceTokenOf(PR);
    expect(choice).toMatch(/^[0-9a-f]{32}$/);
    expect(choice).not.toBe(await tokenOf(PR, NEW));
    expect(await choiceTokenOf('acme/app#13')).not.toBe(choice);
  });
  it('keeps only what reads as a token', async () => {
    const token = await tokenOf(PR, NEW);
    expect(seenOf({ seen: [token, 'acme/app#12', 5] })).toEqual([token]);
    expect(seenOf({})).toEqual([]);
    expect(seenOf(undefined)).toEqual([]);
  });
});

describe('a first confirmation', () => {
  it('is refused for an answer already confirmed: only confirming again adds one', async () => {
    state.confirmations = [{ answerId: 'a1', headSha: OLD, at: '2026-12-01T00:00:00.000Z' }];
    await expect(confirmAnswer('a1', TOM, undefined, await seenAt(NEW))).rejects.toThrow(
      /already confirmed/,
    );
    expect(state.recorded).toEqual([]);
  });
});

describe('what a screen is told of the waiting pull requests', () => {
  it('names them, with their heads, only where a card is shown in full', async () => {
    const { screenFields } = await import('../../src/backend/services/pullRequestBinding');
    const waiting = {
      choices: [
        { value: 'c1', pullRequest: PR },
        { value: 'c2', pullRequest: 'acme/app#13' },
      ],
      heads: { [PR]: NEW },
      tokens: ['t1'],
    };
    expect(screenFields(waiting, false)).toEqual({
      pullRequestChoices: [
        { value: 'c1', label: PR },
        { value: 'c2', label: 'acme/app#13' },
      ],
      waitingHeads: { [PR]: NEW },
      waitingTokens: ['t1'],
    });
    const restricted = screenFields(waiting, true);
    expect(JSON.stringify(restricted)).not.toContain('acme');
    expect(restricted.pullRequestChoices).toEqual([
      { value: 'c1', label: 'Pull request 1' },
      { value: 'c2', label: 'Pull request 2' },
    ]);
    expect(restricted.waitingTokens).toEqual(['t1']);
  });
});
