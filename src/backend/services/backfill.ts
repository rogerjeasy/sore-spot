/**
 * "Which files did the fix change?", answered by the repository's own history, on day one.
 * The GitHub Action's backfill mode reads past commits, groups the files they changed by the
 * work item key (or another tracker's id) each commit names, and sends them through the signed
 * bridge. Here they become proposed places, exactly like a merged pull request's: they match
 * nothing, and warn nobody, until the incident's owner approves them. A key Sore Spot does not
 * know is ignored. The bridge acts as the app, and no person stands behind the request.
 */
import type {
  BackfillItem,
  BridgeBackfillKeysReply,
  BridgeBackfillKeysRequest,
  BridgeBackfillReply,
  BridgeBackfillRequest,
} from '../../shared/bridge/protocol';
import { isSilent } from '../../shared/domain';
import { plural, wordFor } from '../../shared/format';
import type { KnownWorkItem, NamedBy } from '../../core/backfillMatch';
import { backfillLine, knownNames, soreSpotsNamed } from '../../core/backfillMatch';
import { FILES_PER_KEY, isRepositoryWide, UMBRELLA_COMMITS } from '../../core/fixFileRules';
import { isPlainPath } from '../../core/paths';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItems, listRolesOf } from '../store/catalogue/workItems';
import { recordDecision } from '../store/ledger/decisions';
import type { SoreSpotWithState } from '../store/rows';
import { requestChange } from '../writer/effects';
import type { ScopeBinding } from './bridgeScope';
import { soreSpotsInScope } from './bridgeScope';
import { proposeFiles } from './fixFiles';

/** The roles whose commits say where a sore spot sits: its fix and its follow-up. */
const ROLES = new Set(['fix', 'follow_up']);

/** The incident, fix and follow-up of every sore spot given, with their keys and summaries. */
async function knownWorkItems(soreSpots: readonly SoreSpotWithState[]): Promise<KnownWorkItem[]> {
  const roles = (await listRolesOf(soreSpots.map((soreSpot) => soreSpot.id))).filter((role) =>
    ROLES.has(role.role),
  );
  const pairs = [
    ...soreSpots.map((soreSpot) => ({ soreSpotId: soreSpot.id, workItemId: soreSpot.incidentId })),
    ...roles.map((role) => ({ soreSpotId: role.soreSpotId, workItemId: role.workItemId })),
  ];
  const items = new Map(
    (await findWorkItems([...new Set(pairs.map((pair) => pair.workItemId))])).map((item) => [
      item.id,
      item,
    ]),
  );
  const fromIncidents = soreSpots.map((soreSpot) => ({
    soreSpotId: soreSpot.id,
    key: soreSpot.incidentKey,
    title: items.get(soreSpot.incidentId)?.title ?? '',
  }));
  const fromRoles = roles.flatMap((role) => {
    const item = items.get(role.workItemId);
    return item ? [{ soreSpotId: role.soreSpotId, key: item.itemKey, title: item.title }] : [];
  });
  return [...fromIncidents, ...fromRoles];
}

interface Proposed {
  soreSpot: SoreSpotWithState;
  /** "T216140: a.pp, b.pp", one line per key that proposed something new. */
  lines: string[];
  paths: string[];
}

/**
 * The files one key proposes: none for an umbrella task, never the files the whole repository
 * shares, and at most the ten its commits changed most. The Action already did the same; an
 * older one did not.
 */
async function proposeItem(
  soreSpot: SoreSpotWithState,
  item: BackfillItem,
  repository: string,
): Promise<string[]> {
  if (item.commits > UMBRELLA_COMMITS) return [];
  const paths = item.paths
    .filter((path) => isPlainPath(path) && !isRepositoryWide(path))
    .slice(0, FILES_PER_KEY);
  if (paths.length === 0) return [];
  const { added } = await proposeFiles({
    soreSpot,
    paths,
    repository,
    source: 'pull_request',
    by: {},
    reason: backfillLine(item, repository),
  });
  return added;
}

/** One decision and one comment per sore spot, whatever number of keys named it. */
async function tellOwner({ soreSpot, lines, paths }: Proposed, repository: string) {
  const decision = await recordDecision({
    soreSpotId: soreSpot.id,
    kind: 'report_files',
    reason: `${plural(paths.length, 'file')} proposed by past commits in ${repository}: ${paths.join(', ')}`,
    detail: { paths, repository, backfill: lines },
    world: soreSpot.world,
  });
  await requestChange(
    {
      kind: 'comment',
      issueId: soreSpot.incidentId,
      lines: [
        `Past commits in ${repository} proposed ${plural(paths.length, 'file')} this incident's fix or follow-up changed:`,
        ...lines,
        `${wordFor(paths.length, 'It warns', 'They warn')} nobody until the incident’s owner approves ${wordFor(paths.length, 'it', 'them')} in the sore spot’s review.`,
        '— Sore Spot',
      ],
    },
    `backfill:${decision.id}`,
  );
}

/**
 * The sore spots past commits may name, and their work items: open ones only, since a healed
 * or retired sore spot is silent and files proposed now would warn nobody, and for a scoped
 * pairing only those of its own repository.
 */
async function matchable(binding: ScopeBinding) {
  const open = (await listSoreSpots()).filter((soreSpot) => !isSilent(soreSpot.state));
  const soreSpots = await soreSpotsInScope(open, binding);
  return { soreSpots, known: await knownWorkItems(soreSpots) };
}

/**
 * The preflight: which keys and ids name a sore spot past commits may propose files to. The
 * same match as receiveBackfill, so a key said here is a key whose files will be taken.
 */
export async function receiveBackfillKeys(
  request: BridgeBackfillKeysRequest,
  binding: ScopeBinding,
): Promise<BridgeBackfillKeysReply> {
  const asked = request.keys.length + request.refs.length;
  const reply: BridgeBackfillKeysReply = { kind: 'backfill_keys', asked, keys: [], refs: [] };
  if (asked === 0) return reply;
  const { known } = await matchable(binding);
  const names: NamedBy[] = [
    ...request.keys.map((key) => ({ key })),
    ...request.refs.map((ref) => ({ ref })),
  ];
  for (const named of knownNames(names, known))
    if (named.key) reply.keys.push(named.key);
    else if (named.ref) reply.refs.push(named.ref);
  return reply;
}

export async function receiveBackfill(
  request: BridgeBackfillRequest,
  binding: ScopeBinding,
): Promise<BridgeBackfillReply> {
  const reply: BridgeBackfillReply = {
    kind: 'backfill',
    keysSeen: request.items.length,
    ...{ matched: 0, filesProposed: 0, ignored: 0 },
  };
  if (request.items.length === 0) return reply;
  const { soreSpots, known } = await matchable(binding);
  const byId = new Map(soreSpots.map((soreSpot) => [soreSpot.id, soreSpot]));
  const proposed = new Map<string, Proposed>();
  for (const item of request.items) {
    const named = soreSpotsNamed(item, known).flatMap((id) => byId.get(id) ?? []);
    if (named.length === 0) {
      reply.ignored += 1;
      continue;
    }
    reply.matched += 1;
    for (const soreSpot of named) {
      const added = await proposeItem(soreSpot, item, request.repository);
      if (added.length === 0) continue;
      reply.filesProposed += added.length;
      const held = proposed.get(soreSpot.id) ?? { soreSpot, lines: [], paths: [] };
      held.lines.push(`${item.key ?? item.ref}: ${added.join(', ')}`);
      held.paths.push(...added);
      proposed.set(soreSpot.id, held);
    }
  }
  for (const each of proposed.values()) await tellOwner(each, request.repository);
  return reply;
}
