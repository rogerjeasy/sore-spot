/**
 * Whoever confirms an answer sees what it was given for, in one short line, and a pull request's
 * answer carries back what its card showed.
 */
import { describe, expect, it, vi } from 'vitest';
import type { AnswerRow } from '../../src/backend/store/rows';
import { parseBridgeRequest } from '../../src/shared/bridge/protocol';

vi.mock('../../src/backend/store/catalogue/workItems', () => ({ findWorkItems: async () => [] }));
vi.mock('../../src/backend/store/ledger/answers', () => ({ confirmationsOf: async () => [] }));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  entriesByIds: async (ids: string[]) =>
    ids.map((id) => ({ id, path: `modules/varnish/manifests/${id}.pp` })),
}));

const { toAnswerViews } = await import('../../src/backend/services/answerViews');

const row = (places?: string[]): AnswerRow => ({
  id: 'a1',
  soreSpotId: 's1',
  changeKey: 'wi:1',
  kind: 'not_affected',
  line: 'Comments only.',
  actorKind: 'agent',
  neededConfirmation: true,
  surface: 'tool',
  world: 'real',
  at: '2026-12-17T10:00:00.000Z',
  ...(places ? { places } : {}),
});

describe('the confirmer sees what an answer covers', () => {
  it('one short line naming its files', async () => {
    const views = await toAnswerViews([row(['instance'])]);
    expect(views.get('a1')?.covers).toBe('Covers: modules/varnish/manifests/instance.pp');
  });
  it('the pull request it was given for, so the card names it and asks no choice', async () => {
    const views = await toAnswerViews([{ ...row(), pullRequest: 'acme/app#12' }]);
    expect(views.get('a1')?.pullRequest).toBe('acme/app#12');
    expect((await toAnswerViews([row()])).get('a1')?.pullRequest).toBeUndefined();
  });
  it('no line for an answer that covers nothing', async () => {
    expect((await toAnswerViews([row()])).get('a1')?.covers).toBeUndefined();
  });
});

describe('a pull request’s answer carries what its card showed', () => {
  it('reads the ids back, and none when they are missing', () => {
    const answer = {
      kind: 'answer',
      repository: 'acme/api',
      paths: ['a.pp'],
      workItemKey: 'WMR-7',
      soreSpotId: 's1',
      answer: 'not_affected',
      reason: 'Comments only.',
      sentAt: Date.now(),
    };
    expect(parseBridgeRequest(JSON.stringify({ ...answer, covers: ['e1', 'e2'] }))).toMatchObject({
      covers: ['e1', 'e2'],
    });
    expect(parseBridgeRequest(JSON.stringify(answer))).toMatchObject({ covers: undefined });
  });
});
