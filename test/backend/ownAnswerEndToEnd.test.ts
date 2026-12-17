/**
 * End to end through the real rule: giveAnswer, then the answer's view, then the check. A
 * person who answers on a work item where their own agent answered, at a severity where an
 * agent's answer needs another person, does not pass the check until someone else confirms;
 * they cannot confirm it themselves. On sample data their answer stands, and they may still
 * confirm their own agent's answer, as before. Only the store and Jira are replaced.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerRow, ConfirmationRow } from '../../src/backend/store/rows';

const db = vi.hoisted(() => ({
  world: 'real' as 'real' | 'sample',
  answers: [] as AnswerRow[],
  confirmations: [] as ConfirmationRow[],
  /** The pull requests whose checks wait on the work item. */
  waiting: [] as string[],
  /** The note of which pull requests wait cannot be read. */
  unreadable: false,
  bound: [] as Array<[string[], string]>,
  /** The head commit each waiting pull request was last checked at. */
  heads: {} as Record<string, string>,
  /** The viewer may open the incident: its cards are shown in full. */
  browsable: true,
  /** "Hands off" applies at this many of the most severe levels. */
  handsOff: 0,
  /** The person may edit the incident. */
  editsIncident: true,
}));
vi.mock('../../src/backend/store/support/pullRequests', () => ({
  pullRequestsWaiting: async () => {
    if (db.unreadable) throw new Error('storage is down');
    return db.waiting;
  },
  waitingNotes: async () => {
    if (db.unreadable) throw new Error('storage is down');
    return db.waiting.map((pullRequest) => ({ pullRequest, headSha: db.heads[pullRequest] }));
  },
  notePullRequest: async (_id: string, pullRequest: string, waiting: boolean, head?: string) => {
    db.waiting = db.waiting.filter((each) => each !== pullRequest);
    if (waiting) db.waiting.push(pullRequest);
    if (waiting && head) db.heads[pullRequest] = head;
  },
}));

const soreSpot = () => ({
  id: 's1',
  state: 'open',
  world: db.world,
  isMajor: true,
  team: 'Payments',
  audience: 'shared',
  incidentId: 'i1',
  incidentKey: 'INC-1',
  occurredAt: '2026-10-01T00:00:00.000Z',
});

vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({
    priorityOrder: ['Highest', 'High', 'Medium'],
    answerLevels: 3,
    confirmLevels: 2,
    handsOffLevels: db.handsOff,
    silentFiles: [],
  }),
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpot: async () => soreSpot(),
}));
vi.mock('../../src/backend/services/workItems', () => ({
  UserError: class UserError extends Error {},
  nameWorkItem: async (key: string) => ({
    item: { id: '10', itemKey: key, title: 'Tidy the charge code' },
    services: [],
  }),
}));
vi.mock('../../src/backend/services/checkMatch', () => ({
  findTouched: async () => ({
    found: [{ soreSpot: soreSpot(), entries: [], isCure: false, planningOnly: false }],
    healed: [],
    matchedByPathOnly: false,
  }),
}));
vi.mock('../../src/backend/store/ledger/answers', () => ({
  recordAnswer: async (answer: Omit<AnswerRow, 'id' | 'at'>) => {
    const row = {
      ...answer,
      id: `a${db.answers.length + 1}`,
      at: `2026-12-08T10:0${db.answers.length}:00.000Z`,
    } as AnswerRow;
    db.answers.push(row);
    return row;
  },
  currentAnswersOfChange: async (changeKey: string) => {
    const latest = new Map<string, AnswerRow>();
    for (const row of db.answers.filter((each) => each.changeKey === changeKey))
      latest.set(row.soreSpotId, row);
    return [...latest.values()];
  },
  currentAnswersApplyingTo: async (changeKey: string, pullRequest: string) => {
    const latest = new Map<string, AnswerRow>();
    for (const row of db.answers.filter(
      (each) => each.changeKey === changeKey && each.pullRequest === pullRequest,
    ))
      latest.set(row.soreSpotId, row);
    return [...latest.values()];
  },
  currentUnboundAnswers: async (changeKey: string) => {
    const latest = new Map<string, AnswerRow>();
    for (const row of db.answers.filter(
      (each) => each.changeKey === changeKey && each.pullRequest === undefined,
    ))
      latest.set(row.soreSpotId, row);
    return [...latest.values()];
  },
  agentAnsweredFor: async (asked: { changeKey: string; soreSpotId: string; accountId: string }) =>
    db.answers.some(
      (row) =>
        (row.changeKey === asked.changeKey || row.soreSpotId === asked.soreSpotId) &&
        row.actorKind === 'agent' &&
        row.byAccountId === asked.accountId,
    ),
  findAnswer: async (id: string) => db.answers.find((row) => row.id === id),
  recordConfirmation: async (row: Omit<ConfirmationRow, 'id' | 'at'>) => {
    db.confirmations.push({ ...row, id: 'c', at: '2026-12-08T11:00:00.000Z' } as ConfirmationRow);
    return true;
  },
  confirmationsOf: async (ids: string[]) =>
    db.confirmations.filter((row) => ids.includes(row.answerId)),
  bindToPullRequest: async (ids: string[], pullRequest: string) => {
    db.bound.push([ids, pullRequest]);
    for (const row of db.answers)
      if (ids.includes(row.id) && row.pullRequest === undefined) row.pullRequest = pullRequest;
  },
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({ findWorkItems: async () => [] }));
vi.mock('../../src/backend/store/ledger/touches', () => ({
  recordTouch: async () => true,
  placesTouched: async () => [],
}));
vi.mock('../../src/backend/store/ledger/waiting', () => ({
  recordWaitingEntry: async () => true,
  listWaitingOf: async () => [],
}));
vi.mock('../../src/backend/writer/effects', () => ({ requestChange: async () => undefined }));
vi.mock('../../src/backend/jobs/queue', () => ({ enqueue: async () => undefined }));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () => [],
  isUnfinished: () => true,
}));
vi.mock('../../src/backend/requester', () => ({ actorHash: async () => 'h' }));
vi.mock('../../src/backend/jira/viewerReader', () => ({
  canEdit: async (id: string) => (id === 'i1' ? db.editsIncident : true),
  incidentAccess: async () => 'can_read',
}));
vi.mock('../../src/backend/services/cards', () => ({
  buildCards: async (
    requests: Array<{ soreSpot: { id: string }; answer?: unknown; form?: string }>,
  ) =>
    requests.map((request) => ({
      soreSpotId: request.soreSpot.id,
      form: request.form,
      currentAnswer: request.answer,
    })),
}));
vi.mock('../../src/backend/services/healedNotes', () => ({ readHealedNotes: async () => [] }));
vi.mock('../../src/backend/services/touches', () => ({ recordTouches: async () => undefined }));
vi.mock('../../src/backend/services/readers', () => ({
  browsableIncidents: async () => new Set(db.browsable ? ['i1'] : []),
}));
// A token names its pull request and head here, so the tests can read what was sent back.
vi.mock('../../src/backend/services/seenTokens', () => ({
  tokenOf: async (pullRequest: string, headSha: string) => `${pullRequest}@${headSha}`,
  choiceTokenOf: async (pullRequest: string) => `choice:${pullRequest}`,
}));
vi.mock('../../src/backend/sample/status', () => ({ loadedSampleWorld: async () => 'fernhill' }));

const { giveAnswer } = await import('../../src/backend/services/answers');
const { confirmAnswer } = await import('../../src/backend/services/confirmations');
const { check } = await import('../../src/backend/services/check');

const INES = { accountId: 'ines', name: 'Inès Duarte' };
const TOM = { accountId: 'tom', name: 'Tom Okafor' };

/** What a screen opened now sends back. */
const seenNow = () => Object.entries(db.heads).map(([pr, head]) => `${pr}@${head}`);

const answer = (kind: 'agent' | 'person', forPullRequest?: string) =>
  giveAnswer({
    ...(forPullRequest ? { forPullRequest } : {}),
    soreSpotId: 's1',
    workItemKey: 'PAY-9',
    kind: 'not_affected',
    line: 'Only the docs changed.',
    actor: { kind, accountId: INES.accountId },
    by: INES,
    surface: kind === 'agent' ? 'tool' : 'panel',
    readers: ['app'],
    covers: kind === 'agent' ? undefined : [],
    // A screen sends back the head commits it showed; an agent's tool has none.
    ...(kind === 'agent' ? {} : { seen: seenNow() }),
  });

const outcome = async () =>
  (
    await check({
      actor: { kind: 'person', accountId: INES.accountId },
      surface: 'panel',
      workItemKey: 'PAY-9',
      paths: ['src/charge.ts'],
      readers: ['app'],
      preview: true,
    })
  ).outcome;

beforeEach(() => {
  db.world = 'real';
  db.answers = [];
  db.confirmations = [];
  db.waiting = [];
  db.unreadable = false;
  db.bound = [];
  db.heads = {};
  db.browsable = true;
  db.handsOff = 0;
  db.editsIncident = true;
});

describe('an answer given while a pull request’s check waits', () => {
  it('is bound to that pull request', async () => {
    db.waiting = ['acme/app#12'];
    await answer('person');
    expect(db.answers[0]?.pullRequest).toBe('acme/app#12');
  });
  it('stands for any pull request when none waits', async () => {
    await answer('person');
    expect(db.answers[0]?.pullRequest).toBeUndefined();
  });
  it('an agent’s answer confirmed while one waits is bound to it then', async () => {
    await answer('agent');
    db.waiting = ['acme/app#12'];
    await confirmAnswer('a1', { accountId: 'tom', name: 'Tom Okafor' });
    expect(db.bound).toEqual([[['a1'], 'acme/app#12']]);
  });
});

describe('the head commit an answer and its confirmation are given at', () => {
  it('an answer given while a pull request waits keeps the head commit it was checked at', async () => {
    db.waiting = ['acme/app#12'];
    db.heads = { 'acme/app#12': 'aaaaaaa1' };
    await answer('person');
    expect(db.answers[0]).toMatchObject({ pullRequest: 'acme/app#12', headSha: 'aaaaaaa1' });
  });
  it('a confirmation keeps the head commit its pull request waits at now', async () => {
    db.waiting = ['acme/app#12'];
    db.heads = { 'acme/app#12': 'aaaaaaa1' };
    await answer('agent');
    db.heads = { 'acme/app#12': 'bbbbbbb2' };
    await confirmAnswer('a1', TOM, undefined, ['acme/app#12@bbbbbbb2']);
    expect(db.confirmations[0]).toMatchObject({ answerId: 'a1', headSha: 'bbbbbbb2' });
  });
  it('a confirmation that binds an answer keeps that pull request’s head commit', async () => {
    await answer('agent');
    db.waiting = ['acme/app#12'];
    db.heads = { 'acme/app#12': 'ccccccc3' };
    await confirmAnswer('a1', TOM, undefined, ['acme/app#12@ccccccc3']);
    expect(db.confirmations[0]).toMatchObject({ headSha: 'ccccccc3' });
  });
});

describe('an answer while several pull requests of the work item wait', () => {
  beforeEach(() => {
    db.waiting = ['acme/app#12', 'acme/app#13'];
  });
  it('is bound to the one the person chose, not the last one noted', async () => {
    await answer('person', 'acme/app#12');
    expect(db.answers[0]?.pullRequest).toBe('acme/app#12');
  });
  it('is refused, in plain words naming none of them, when none was chosen', async () => {
    await expect(answer('person')).rejects.toThrow(
      'Several pull requests wait on this work item. Choose the one this is for.',
    );
    expect(db.answers).toEqual([]);
  });
  it('is refused when the one chosen does not wait: a screen cannot name any pull request', async () => {
    await expect(answer('person', 'acme/app#99')).rejects.toThrow(
      'The pull request you chose no longer waits for an answer. Reload the work item and try again.',
    );
    expect(db.answers).toEqual([]);
  });
  it('a confirmation is bound to the one chosen, and refused without one', async () => {
    db.waiting = [];
    await answer('agent');
    db.waiting = ['acme/app#12', 'acme/app#13'];
    await expect(confirmAnswer('a1', TOM)).rejects.toThrow(/Choose the one this is for/);
    expect(db.confirmations).toEqual([]);
    await confirmAnswer('a1', TOM, 'acme/app#13');
    expect(db.bound).toEqual([[['a1'], 'acme/app#13']]);
  });
});

describe('confirming an answer already given for a pull request', () => {
  beforeEach(async () => {
    db.waiting = ['acme/app#12'];
    await answer('agent');
    db.waiting = ['acme/app#12', 'acme/app#13'];
  });
  it('is refused when the person chose another pull request, and nothing is recorded', async () => {
    await expect(confirmAnswer('a1', TOM, 'acme/app#13')).rejects.toThrow(
      'An answer here was given for another pull request than the one you chose.',
    );
    expect(db.confirmations).toEqual([]);
    expect(db.bound).toEqual([]);
  });
  it('stands for its own pull request when none was chosen, though several wait', async () => {
    await confirmAnswer('a1', TOM);
    expect(db.confirmations).toHaveLength(1);
    expect(db.bound).toEqual([]);
    expect(db.answers[0]?.pullRequest).toBe('acme/app#12');
  });
});

describe('the work item’s panel names the pull requests that wait', () => {
  const onPanel = () =>
    check({
      actor: { kind: 'person', accountId: TOM.accountId },
      surface: 'panel',
      workItemKey: 'PAY-9',
      paths: [],
      readers: ['user'],
    });
  it('when several wait, so the person can choose', async () => {
    db.waiting = ['acme/app#12', 'acme/app#13'];
    expect((await onPanel()).pullRequestChoices).toEqual([
      { value: 'choice:acme/app#12', label: 'acme/app#12' },
      { value: 'choice:acme/app#13', label: 'acme/app#13' },
    ]);
  });
  it('to a viewer shown only restricted cards, by number, with no name or head', async () => {
    db.browsable = false;
    db.waiting = ['acme/app#12', 'acme/app#13'];
    db.heads = { 'acme/app#12': 'aaaaaaa1' };
    const panel = await onPanel();
    expect(panel.pullRequestChoices).toEqual([
      { value: 'choice:acme/app#12', label: 'Pull request 1' },
      { value: 'choice:acme/app#13', label: 'Pull request 2' },
    ]);
    expect(panel.waitingHeads).toBeUndefined();
    expect(panel.waitingTokens).toEqual(['acme/app#12@aaaaaaa1']);
    expect(panel.cards.length).toBeGreaterThan(0);
    expect(panel.cards.map((card) => card.form)).toEqual(['restricted']);
  });
  it('an answer given for the choice a screen sent is bound to its pull request', async () => {
    db.waiting = ['acme/app#12', 'acme/app#13'];
    await answer('person', 'choice:acme/app#13');
    expect(db.answers[0]?.pullRequest).toBe('acme/app#13');
  });
  it('not when one waits: the answer binds to it', async () => {
    db.waiting = ['acme/app#12'];
    expect((await onPanel()).pullRequestChoices).toBeUndefined();
  });
  it('with the head commit each waits at, which the screen sends back', async () => {
    db.waiting = ['acme/app#12', 'acme/app#13'];
    db.heads = { 'acme/app#12': 'aaaaaaa1' };
    const panel = await onPanel();
    expect(panel.waitingHeads).toEqual({ 'acme/app#12': 'aaaaaaa1' });
    expect(panel.waitingTokens).toEqual(['acme/app#12@aaaaaaa1']);
  });
  it('offers to confirm again an answer confirmed at an older head of its pull request', async () => {
    db.waiting = ['acme/app#12'];
    db.heads = { 'acme/app#12': 'aaaaaaa1' };
    await answer('agent');
    await confirmAnswer('a1', TOM, undefined, ['acme/app#12@aaaaaaa1']);
    expect((await onPanel()).cards[0]?.currentAnswer?.confirmAgainAt).toBeUndefined();
    db.heads = { 'acme/app#12': 'bbbbbbb2' };
    expect((await onPanel()).cards[0]?.currentAnswer?.confirmAgainAt).toBe('bbbbbbb2');
  });
});

describe('when which pull request waits cannot be read', () => {
  it('an answer is refused, and nothing is recorded', async () => {
    db.unreadable = true;
    await expect(answer('person')).rejects.toThrow(
      'Could not read which pull request waits; try again.',
    );
    expect(db.answers).toEqual([]);
  });
  it('a confirmation is refused before it is recorded, so none is left unbound', async () => {
    await answer('agent');
    db.unreadable = true;
    await expect(confirmAnswer('a1', TOM)).rejects.toThrow(
      'Could not read which pull request waits; try again.',
    );
    expect(db.confirmations).toEqual([]);
  });
});

describe('a person answering behind their own agent, on the site’s records', () => {
  it('stays answer needed until someone else confirms; they cannot confirm it themselves', async () => {
    await answer('agent');
    expect(await outcome()).toBe('answer_needed');
    const own = await answer('person');
    expect(own.neededConfirmation).toBe(true);
    expect(await outcome()).toBe('answer_needed');
    await expect(confirmAnswer(own.id, INES)).rejects.toThrow(/Someone other than Inès Duarte/);
    expect(await outcome()).toBe('answer_needed');
    await confirmAnswer(own.id, TOM);
    expect(await outcome()).toBe('note');
  });
  it('a person whose agent never answered here is taken at once', async () => {
    await answer('person');
    expect(await outcome()).toBe('note');
  });
});

describe('on sample data, as before', () => {
  it('their own answer stands, and they may confirm their own agent’s answer', async () => {
    db.world = 'sample';
    const agents = await answer('agent');
    expect(await outcome()).toBe('answer_needed');
    await confirmAnswer(agents.id, INES);
    expect(await outcome()).toBe('note');
    await answer('person');
    expect(await outcome()).toBe('note');
  });
});

describe('the live flow: an agent checks over MCP, opens a pull request, a person confirms', () => {
  const pullRequestCheck = async (headSha: string) =>
    (
      await check({
        actor: { kind: 'person' },
        surface: 'pull_request',
        workItemKey: 'PAY-9',
        repository: 'acme/app',
        paths: ['src/charge.ts'],
        readers: ['app'],
        pullRequest: 'acme/app#12',
        wholeChange: true,
        headSha,
      })
    ).outcome;

  it('the agent’s answer given before the pull request waits binds only when confirmed', async () => {
    // The agent answers through its tool; no pull request waits yet.
    await answer('agent');
    expect(db.answers[0]?.pullRequest).toBeUndefined();
    // The pull request's check asks for an answer bound to it, and waits.
    expect(await pullRequestCheck('aaaaaaa1')).toBe('answer_needed');
    expect(db.waiting).toEqual(['acme/app#12']);
    // A person confirms the agent's answer in Jira: it binds to the waiting pull request.
    await confirmAnswer('a1', TOM, undefined, ['acme/app#12@aaaaaaa1']);
    expect(db.answers[0]?.pullRequest).toBe('acme/app#12');
    expect(await pullRequestCheck('aaaaaaa1')).not.toBe('answer_needed');
    // A new commit asks again: the agent's answer is bound to the head it was confirmed at.
    expect(await pullRequestCheck('bbbbbbb2')).toBe('answer_needed');
  });
});

describe('hands off, on a pull request whose maker cannot be told', () => {
  const unknownMaker = async () =>
    (
      await check({
        actor: { kind: 'person' },
        surface: 'pull_request',
        workItemKey: 'PAY-9',
        repository: 'acme/app',
        paths: ['src/charge.ts'],
        readers: ['app'],
        pullRequest: 'acme/app#12',
        wholeChange: true,
        headSha: 'aaaaaaa1',
        maybeAgent: true,
      })
    ).outcome;

  beforeEach(() => {
    db.handsOff = 1;
    db.waiting = ['acme/app#12'];
    db.heads = { 'acme/app#12': 'aaaaaaa1' };
  });

  it('asks for a person’s confirmation, not hands off for ever', async () => {
    expect(await unknownMaker()).toBe('answer_needed');
  });

  it('a person who may edit the incident clears it with their answer in Jira', async () => {
    await answer('person');
    expect(db.confirmations).toEqual([
      expect.objectContaining({ answerId: 'a1', byAccountId: 'ines', headSha: 'aaaaaaa1' }),
    ]);
    expect(await unknownMaker()).toBe('note');
  });

  it('an answer from a person who may not edit the incident does not clear it', async () => {
    db.editsIncident = false;
    await answer('person');
    expect(db.confirmations).toEqual([]);
    expect(await unknownMaker()).toBe('answer_needed');
  });

  it('an agent still may not answer at hands off', async () => {
    await expect(answer('agent')).rejects.toThrow('Hands off');
  });
});
