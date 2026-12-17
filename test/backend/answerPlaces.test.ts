/**
 * An answer belongs to the places it was given for, not to whatever the work item's change
 * touches later. A push that reaches more of the sore code, or another pull request retitled to
 * the same work item, asks again.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoreSpotWithState } from '../../src/backend/store/rows';
import { renderForAgent } from '../../src/shared/agentText';
import { toBridgeReply } from '../../src/shared/bridge/reply';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';
import type { AnswerView } from '../../src/shared/views/card';

const state = vi.hoisted(() => ({
  answer: undefined as unknown,
  places: undefined as string[] | undefined,
  entries: [] as string[],
  /** Every place the work item's changes have matched, as the checks recorded them. */
  touched: [] as string[],
}));

vi.mock('../../src/backend/store/ledger/touches', () => ({
  placesTouched: async () => state.touched,
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  entriesByIds: async (ids: string[]) => ids.map((id) => ({ id, kind: 'file', path: `${id}.pp` })),
}));

vi.mock('../../src/backend/jira/issues', () => ({ searchIssues: async () => [] }));
vi.mock('../../src/backend/jira/viewerReader', () => ({ incidentAccess: async () => 'unknown' }));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => DEFAULT_SETTINGS,
}));
vi.mock('../../src/backend/store/ledger/answers', () => ({
  confirmationsOf: async () => [],
  currentAnswersOfChange: async () =>
    state.answer ? [{ id: 'ans1', soreSpotId: 'a', changeKey: 'w1', places: state.places }] : [],
}));
vi.mock('../../src/backend/services/answerViews', () => ({
  toAnswerViews: async () => new Map(state.answer ? [['ans1', state.answer]] : []),
}));
vi.mock('../../src/backend/services/changes', () => ({ changeKeyOf: (id: string) => id }));
vi.mock('../../src/backend/services/checkMatch', () => ({
  findTouched: async () => ({
    found: [
      {
        soreSpot,
        entries: state.entries.map((id) => ({ id, kind: 'file', path: `${id}.pp` })),
        isCure: false,
        planningOnly: false,
      },
    ],
    healed: [],
    matchedByPathOnly: false,
  }),
}));
vi.mock('../../src/backend/services/refs', () => ({
  toWorkItemRef: () => ({ key: 'WMR-7', title: 't' }),
}));
vi.mock('../../src/backend/services/healedNotes', () => ({ readHealedNotes: async () => [] }));
vi.mock('../../src/backend/sample/status', () => ({ loadedSampleWorld: async () => 'wikimedia' }));
vi.mock('../../src/backend/services/touches', () => ({ recordTouches: async () => undefined }));
vi.mock('../../src/backend/services/workItems', () => ({
  nameWorkItem: async () => ({ item: { id: 'w1', itemKey: 'WMR-7', title: 't' }, services: [] }),
}));
vi.mock('../../src/backend/services/cards', () => ({
  buildCards: async (
    requests: Array<{
      soreSpot: { id: string };
      form: string;
      asked: string;
      answer?: unknown;
      answerOutgrown?: boolean;
      covers?: unknown;
    }>,
  ) =>
    requests.map((request) => ({
      soreSpotId: request.soreSpot.id,
      state: 'open',
      form: request.form,
      world: 'real',
      sameCause: false,
      places: [],
      team: 'Traffic',
      asked: request.asked,
      currentAnswer: request.answer,
      ...(request.answerOutgrown ? { answerOutgrown: true } : {}),
      covers: request.covers,
    })),
}));

const { check } = await import('../../src/backend/services/check');

const soreSpot = {
  id: 'a',
  incidentId: '1',
  incidentKey: 'WMR-4',
  incidentTitle: 'Server errors',
  projectKey: 'WMR',
  priorityName: 'Highest',
  isMajor: true,
  hasSecurityLevel: false,
  occurredAt: '2020-01-08T00:00:00.000Z',
  team: 'Traffic',
  audience: 'shared',
  world: 'real',
  origin: 'scan',
  createdAt: '2026-10-02T00:00:00.000Z',
  state: 'open',
  stateAt: '2026-10-03T00:00:00.000Z',
} as SoreSpotWithState;

const answer = (overrides: Partial<AnswerView> = {}): AnswerView => ({
  id: 'ans1',
  kind: 'not_affected',
  line: 'Only the comments in instance.pp change.',
  by: { accountId: 'p1', name: 'Pat' } as AnswerView['by'],
  actorKind: 'agent',
  at: '2026-10-04T00:00:00.000Z',
  unconfirmed: false,
  ...overrides,
});

const pullRequest = () =>
  check({
    actor: { kind: 'agent', accountId: 'p1' },
    surface: 'pull_request',
    workItemKey: 'WMR-7',
    paths: ['modules/varnish/manifests/instance.pp'],
    readers: ['app'],
  });

/** The work item's panel names no file. */
const panel = () =>
  check({
    actor: { kind: 'person', accountId: 'p2' },
    surface: 'panel',
    workItemKey: 'WMR-7',
    paths: [],
    readers: ['app'],
  });

beforeEach(() => {
  state.answer = answer();
  state.places = ['e1'];
  state.entries = ['e1'];
  state.touched = ['e1'];
});

describe('an answer stands only for the places it was given for', () => {
  it('the same places: it stands', async () => {
    expect((await pullRequest()).outcome).toBe('note');
  });
  it('push after confirm: a confirmed answer, then a push reaching another sore file, asks again', async () => {
    state.entries = ['e1', 'e2'];
    const result = await pullRequest();
    expect(result.outcome).toBe('answer_needed');
    expect(result.cards[0]?.currentAnswer).toBeUndefined();
    expect(result.cards[0]?.answerOutgrown).toBe(true);
    expect(renderForAgent(result)).toContain(
      'The change now touches more of this code than when it was answered.',
    );
    expect(toBridgeReply(result).cards[0]?.lines).toContain(
      'The change now touches more of this code than when it was answered.',
    );
  });
  it('retitle to another item: a pull request on other files named after an answered work item asks again', async () => {
    state.entries = ['e9'];
    expect((await pullRequest()).outcome).toBe('answer_needed');
  });
  it('fewer places than answered for: it stands', async () => {
    state.places = ['e1', 'e2'];
    expect((await pullRequest()).outcome).toBe('note');
  });
  it('the merge gate reads the pull request’s own files, not what earlier checks recorded', async () => {
    // An agent's check once claimed e3 through the tool; this pull request touches only e1.
    state.touched = ['e1', 'e3'];
    expect((await pullRequest()).outcome).toBe('note');
  });
  it('the card says what it matches: the ids an answer sends back, and their names', async () => {
    state.answer = undefined;
    state.entries = ['e2', 'e1'];
    const card = (await pullRequest()).cards[0];
    expect(card?.covers).toEqual({ entryIds: ['e1', 'e2'], names: ['e1.pp', 'e2.pp'] });
  });
  it('the panel, which names no file, shows every entry a check of the work item matched', async () => {
    state.entries = [];
    state.touched = ['e1', 'e2'];
    const result = await panel();
    expect(result.cards[0]?.covers).toMatchObject({ entryIds: ['e1', 'e2'] });
    expect(result.outcome).toBe('answer_needed');
  });
  it('the panel, when the answer covers what was recorded: it stands', async () => {
    state.entries = [];
    expect((await panel()).outcome).toBe('note');
  });
  it('an answer from before places were kept asks again where a sore file is matched', async () => {
    state.places = undefined;
    expect((await pullRequest()).outcome).toBe('answer_needed');
  });
});
