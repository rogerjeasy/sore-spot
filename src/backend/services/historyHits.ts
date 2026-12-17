/**
 * Hits from history: on day one, "times hit" counts the past commits that changed a sore
 * spot's files, read by the GitHub Action's backfill, instead of waiting a month for pull
 * requests and agents to hit it live. Each commit is one hit per sore spot, kept as a touch
 * marked "history", written only if absent, so a second run counts nothing twice. Nothing else
 * changes: no sore spot is made, no place is added or approved, and only open sore spots of
 * the real world, in the pairing's own repository, are counted.
 */
import type {
  BridgeBackfillHitsReply,
  BridgeBackfillHitsRequest,
} from '../../shared/bridge/protocol';
import { isSilent } from '../../shared/domain';
import type { PlannedHit } from '../../core/historyHits';
import { planHistoryHits } from '../../core/historyHits';
import { actorHash } from '../requester';
import { listEntriesOf } from '../store/catalogue/footprint';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { firstLiveTouches, recordTouchesAll } from '../store/ledger/touches';
import type { SoreSpotWithState } from '../store/rows';
import type { ScopeBinding } from './bridgeScope';
import { soreSpotsInScope } from './bridgeScope';
import { refreshPressureFields } from './touches';

/** The sore spots past commits may hit: open, on the site's own records, in this scope. */
async function countable(binding: ScopeBinding): Promise<SoreSpotWithState[]> {
  const open = (await listSoreSpots()).filter(
    (soreSpot) => soreSpot.world === 'real' && !isSilent(soreSpot.state),
  );
  return soreSpotsInScope(open, binding);
}

/**
 * The Action's hash of an author, hashed again with this site's secret: the same author is one
 * person across runs, and the hash means nothing on another site.
 */
async function siteHashes(hits: readonly PlannedHit[]): Promise<Map<string, string>> {
  const authors = [...new Set(hits.map((hit) => hit.author))];
  const hashed = await Promise.all(
    authors.map((author) => actorHash({ kind: 'person', externalId: `git:${author}` })),
  );
  return new Map(authors.map((author, index) => [author, hashed[index] ?? '']));
}

export async function receiveBackfillHits(
  request: BridgeBackfillHitsRequest,
  binding: ScopeBinding,
  now = new Date(),
): Promise<BridgeBackfillHitsReply> {
  const reply: BridgeBackfillHitsReply = {
    kind: 'backfill_hits',
    changesSeen: request.changes.length,
    ...{ hits: 0, already: 0, soreSpots: 0, ignored: 0 },
  };
  if (request.changes.length === 0) return reply;
  const soreSpots = await countable(binding);
  const ids = soreSpots.map((soreSpot) => soreSpot.id);
  const [places, live] = await Promise.all([listEntriesOf(ids), firstLiveTouches(ids)]);
  const plan = planHistoryHits({
    changes: request.changes,
    repository: request.repository,
    singleRepository: binding?.singleRepository === true,
    soreSpots,
    places,
    firstLiveHit: new Map(live.map((touch) => [touch.soreSpotId, touch.firstAt])),
    now,
  });
  reply.ignored = plan.ignored;
  if (plan.hits.length === 0) return reply;
  const hashes = await siteHashes(plan.hits);
  const worldOf = new Map(soreSpots.map((soreSpot) => [soreSpot.id, soreSpot.world]));
  reply.hits = await recordTouchesAll(
    plan.hits.map((hit) => ({
      soreSpotId: hit.soreSpotId,
      changeKey: hit.changeKey,
      actorKind: 'person',
      actorHash: hashes.get(hit.author) ?? '',
      surface: 'history',
      entryId: hit.entryId,
      place: hit.place,
      world: worldOf.get(hit.soreSpotId) ?? 'real',
      at: hit.at,
    })),
  );
  reply.already = plan.hits.length - reply.hits;
  const reached = [...new Set(plan.hits.map((hit) => hit.soreSpotId))];
  reply.soreSpots = reached.length;
  if (reply.hits > 0) await refreshPressureFields(reached);
  return reply;
}
