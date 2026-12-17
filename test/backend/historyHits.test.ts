/**
 * Hits from history, through the bridge: each past commit that changed an approved or proposed
 * file of an open sore spot on the site's own records is one hit, marked "history", at the
 * commit's time, for an author hashed again with the site's secret. A second run counts
 * nothing twice; nothing is approved, proposed or made; a scoped pairing counts only sore
 * spots of its own repository. The store is replaced; each test sets up what it holds.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BridgeBackfillHitsRequest, HistoryChange } from '../../src/shared/bridge/protocol';

interface Touch {
  soreSpotId: string;
  changeKey: string;
  actorKind: string;
  actorHash: string;
  surface: string;
  entryId?: string;
  place: string;
  world: string;
  at?: string;
}

const state = vi.hoisted(() => ({
  soreSpots: [] as Array<{ id: string; state: string; world: string; occurredAt: string }>,
  places: [] as Array<{
    id: string;
    soreSpotId: string;
    kind: string;
    status: string;
    repository?: string;
    path?: string;
  }>,
  touches: [] as Touch[],
  refreshed: [] as string[][],
}));

vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  listSoreSpots: async () => state.soreSpots,
  findSoreSpot: async (id: string) => state.soreSpots.find((each) => each.id === id),
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  listEntriesOf: async (ids: string[]) =>
    state.places.filter((place) => ids.includes(place.soreSpotId)),
}));
vi.mock('../../src/backend/store/ledger/touches', () => ({
  recordTouchesAll: async (touches: Touch[]) => {
    let written = 0;
    for (const touch of touches) {
      const there = state.touches.some(
        (each) => each.soreSpotId === touch.soreSpotId && each.changeKey === touch.changeKey,
      );
      if (there) continue;
      state.touches.push(touch);
      written += 1;
    }
    return written;
  },
  firstLiveTouches: async (ids: string[]) => {
    const first = new Map<string, string>();
    for (const touch of state.touches)
      if (ids.includes(touch.soreSpotId) && touch.surface !== 'history' && touch.at)
        if (!first.has(touch.soreSpotId) || touch.at < (first.get(touch.soreSpotId) ?? ''))
          first.set(touch.soreSpotId, touch.at);
    return [...first].map(([soreSpotId, firstAt]) => ({ soreSpotId, firstAt }));
  },
}));
vi.mock('../../src/backend/requester', () => ({
  actorHash: async (actor: { kind: string; externalId?: string }) =>
    `site(${actor.kind}:${actor.externalId})`,
}));
vi.mock('../../src/backend/services/touches', () => ({
  refreshPressureFields: async (ids: string[]) => {
    state.refreshed.push(ids);
  },
}));

const { receiveBackfillHits } = await import('../../src/backend/services/historyHits');

const NOW = new Date('2026-12-17T12:00:00.000Z');
const REPOSITORY = 'wikimedia/operations-puppet';
const ADA = 'a'.repeat(64);
const BOB = 'b'.repeat(64);
const VCL = 'modules/varnish/manifests/wikimedia_vcl.pp';

const change = (sha: string, at: string, author: string, paths: string[]): HistoryChange => ({
  sha: sha.repeat(40),
  at,
  author,
  paths,
});
const request = (changes: HistoryChange[], repository = REPOSITORY): BridgeBackfillHitsRequest => ({
  kind: 'backfill_hits',
  repository,
  changes,
});

const CHANGES = [
  change('1', '2026-12-10T09:00:00.000Z', ADA, [VCL, 'README.md']),
  change('2', '2026-12-12T09:00:00.000Z', BOB, ['modules/varnish/manifests/instance.pp']),
  change('3', '2026-12-14T09:00:00.000Z', ADA, ['docs/unrelated.md']),
];

beforeEach(() => {
  state.soreSpots = [
    { id: 's1', state: 'open', world: 'real', occurredAt: '2026-01-01T00:00:00.000Z' },
    { id: 's2', state: 'proposed', world: 'real', occurredAt: '2026-01-01T00:00:00.000Z' },
  ];
  state.places = [
    {
      id: 'e1',
      soreSpotId: 's1',
      kind: 'file',
      status: 'approved',
      repository: REPOSITORY,
      path: VCL,
    },
    {
      id: 'e2',
      soreSpotId: 's2',
      kind: 'file',
      status: 'proposed',
      repository: REPOSITORY,
      path: 'modules/varnish/manifests/instance.pp',
    },
    {
      id: 'e3',
      soreSpotId: 's2',
      kind: 'file',
      status: 'approved',
      repository: REPOSITORY,
      path: VCL,
    },
  ];
  state.touches = [];
  state.refreshed = [];
});

describe('receiveBackfillHits', () => {
  it('records a hit per commit and sore spot, marked history, at the commit’s time', async () => {
    const reply = await receiveBackfillHits(request(CHANGES), undefined, NOW);
    expect(reply).toEqual({
      kind: 'backfill_hits',
      changesSeen: 3,
      hits: 3,
      already: 0,
      soreSpots: 2,
      ignored: 1,
    });
    expect(state.touches).toEqual([
      {
        soreSpotId: 's1',
        changeKey: `commit:${'1'.repeat(40)}`,
        actorKind: 'person',
        actorHash: `site(person:git:${ADA})`,
        surface: 'history',
        entryId: 'e1',
        place: VCL,
        world: 'real',
        at: '2026-12-10T09:00:00.000Z',
      },
      expect.objectContaining({ soreSpotId: 's2', changeKey: `commit:${'1'.repeat(40)}` }),
      expect.objectContaining({ soreSpotId: 's2', changeKey: `commit:${'2'.repeat(40)}` }),
    ]);
    expect(state.refreshed).toEqual([['s1', 's2']]);
  });
  it('counts nothing twice when backfill runs again', async () => {
    await receiveBackfillHits(request(CHANGES), undefined, NOW);
    state.refreshed = [];
    const again = await receiveBackfillHits(request(CHANGES), undefined, NOW);
    expect(again).toMatchObject({ hits: 0, already: 3, soreSpots: 2 });
    expect(state.touches).toHaveLength(3);
    expect(state.refreshed).toEqual([]);
  });
  it('never approves, proposes or makes anything', async () => {
    const before = structuredClone({ soreSpots: state.soreSpots, places: state.places });
    await receiveBackfillHits(request(CHANGES), undefined, NOW);
    expect({ soreSpots: state.soreSpots, places: state.places }).toEqual(before);
  });
  it('a scoped pairing counts only sore spots of its own repository', async () => {
    state.places = [
      {
        id: 'e1',
        soreSpotId: 's1',
        kind: 'file',
        status: 'approved',
        repository: REPOSITORY,
        path: VCL,
      },
      {
        id: 'e3',
        soreSpotId: 's2',
        kind: 'file',
        status: 'approved',
        repository: 'acme/cdn',
        path: VCL,
      },
    ];
    const reply = await receiveBackfillHits(
      request(CHANGES),
      { repository: REPOSITORY, singleRepository: true },
      NOW,
    );
    expect(reply).toMatchObject({ hits: 1, soreSpots: 1 });
    expect(state.touches.map((touch) => touch.soreSpotId)).toEqual(['s1']);
  });
  it('the shared secret still keeps each place to the repository it names', async () => {
    state.places = [
      {
        id: 'e3',
        soreSpotId: 's2',
        kind: 'file',
        status: 'approved',
        repository: 'acme/cdn',
        path: VCL,
      },
    ];
    expect(await receiveBackfillHits(request(CHANGES), undefined, NOW)).toMatchObject({ hits: 0 });
  });
  it('leaves out healed and sample sore spots, and removed places', async () => {
    state.soreSpots = [
      { id: 's1', state: 'healed', world: 'real', occurredAt: '2026-01-01T00:00:00.000Z' },
      { id: 's2', state: 'open', world: 'sample', occurredAt: '2026-01-01T00:00:00.000Z' },
      { id: 's3', state: 'open', world: 'real', occurredAt: '2026-01-01T00:00:00.000Z' },
    ];
    state.places = [
      { id: 'e1', soreSpotId: 's1', kind: 'file', status: 'approved', path: VCL },
      { id: 'e2', soreSpotId: 's2', kind: 'file', status: 'approved', path: VCL },
      { id: 'e3', soreSpotId: 's3', kind: 'file', status: 'removed', path: VCL },
    ];
    expect(await receiveBackfillHits(request(CHANGES), undefined, NOW)).toMatchObject({
      hits: 0,
      ignored: 3,
    });
    expect(state.touches).toEqual([]);
  });
  it('counts only the time the sore spot was open, before a change hit it live', async () => {
    state.soreSpots = [
      { id: 's1', state: 'open', world: 'real', occurredAt: '2026-12-11T00:00:00.000Z' },
    ];
    state.touches = [
      {
        soreSpotId: 's1',
        changeKey: 'wi:10001',
        actorKind: 'person',
        actorHash: 'x',
        surface: 'pull_request',
        place: VCL,
        world: 'real',
        at: '2026-12-13T00:00:00.000Z',
      },
    ];
    const changes = [
      change('1', '2026-12-10T09:00:00.000Z', ADA, [VCL]), // before the incident
      change('2', '2026-12-12T09:00:00.000Z', ADA, [VCL]), // counted
      change('3', '2026-12-14T09:00:00.000Z', BOB, [VCL]), // seen live already
    ];
    expect(await receiveBackfillHits(request(changes), undefined, NOW)).toMatchObject({
      hits: 1,
      ignored: 2,
    });
    expect(state.touches.map((touch) => touch.changeKey)).toEqual([
      'wi:10001',
      `commit:${'2'.repeat(40)}`,
    ]);
  });
  it('drops a commit dated in the future or older than 1,000 days', async () => {
    const changes = [
      change('1', '2027-01-01T00:00:00.000Z', ADA, [VCL]),
      change('2', '2023-01-01T00:00:00.000Z', ADA, [VCL]),
    ];
    state.soreSpots = [
      { id: 's1', state: 'open', world: 'real', occurredAt: '2020-01-01T00:00:00.000Z' },
    ];
    expect(await receiveBackfillHits(request(changes), undefined, NOW)).toMatchObject({
      hits: 0,
      ignored: 2,
    });
  });
});
