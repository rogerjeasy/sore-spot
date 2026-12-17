/**
 * Evidence E5 and repository places, read from Jira Service Management's change records: the
 * "[System] Change" work items that mirror Bitbucket Pipelines deployments and are linked to
 * the work they deployed through "Deployments".
 *
 * A done follow-up whose change record reached production and was completed counts as deployed,
 * when the record was created by an integration (not typed by a person) and names a repository
 * every sore spot it follows up names (core/changeRecords.ts). A declined, cancelled, rejected or
 * failed change deployed nothing. Any other change to production is "unclear": it heals nothing
 * on its own, and the owner may confirm the fix is live. One that reached only Test or Staging
 * does not count either, and its panel says how far it got. The
 * repositories those records name are proposed as places, whole repositories with no file,
 * waiting for the owner like any reported file. Reading never decides: the lifecycle rule does.
 */
import type { ReadChange, UnclearChange } from '../../core/changeRecords';
import type { PlaceRepository } from '../../core/pipelineReport';
import {
  changeSeq,
  changeVerdict,
  datedChangeEvidence,
  finishedSinceReopening,
  readChange,
  recordsChangeEvidence,
  repositoryPlaces,
} from '../../core/changeRecords';
import { isSilent } from '../../shared/domain';
import {
  changeVerdictWords,
  unclearChangeWords,
  unfinishedChangesWords,
} from '../../shared/evidenceWords';
import { readChangeRecords } from '../jira/changeRecords';
import type { As } from '../jira/client';
import { addEntry, listEntriesOf } from '../store/catalogue/footprint';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItems, listRolesOf, listRolesOfWorkItems } from '../store/catalogue/workItems';
import { latestEvidence, recordEvidence } from '../store/ledger/evidence';
import type { WorkRoleRow } from '../store/rows';
import { readableIds } from './readers';

type Changes = Map<string, ReadChange[]>;

/** The roles whose deployments are read: the fix, and the follow-ups, confirmed or possible. */
const READ = new Set(['fix', 'follow_up', 'possible']);
const EVIDENCE = new Set(['follow_up', 'possible']);

async function readParsed(workItemIds: readonly string[], as: As): Promise<Changes> {
  const parsed: Changes = new Map();
  if (workItemIds.length === 0) return parsed;
  for (const [id, facts] of await readChangeRecords(workItemIds, as)) {
    const read = facts.flatMap((fact) => readChange(fact) ?? []);
    if (read.length > 0) parsed.set(id, read);
  }
  return parsed;
}

interface SoreSpotPlaces {
  soreSpotId: string;
  places: PlaceRepository[];
}

/** For each follow-up, the places of each sore spot it follows up: what binds a change. */
async function placesOf(followUpIds: readonly string[]): Promise<Map<string, SoreSpotPlaces[]>> {
  const roles = (await listRolesOfWorkItems(followUpIds)).filter((role) => EVIDENCE.has(role.role));
  const entries = await listEntriesOf([...new Set(roles.map((role) => role.soreSpotId))]);
  const result = new Map<string, SoreSpotPlaces[]>();
  for (const id of followUpIds) {
    const soreSpotIds = [
      ...new Set(roles.filter((role) => role.workItemId === id).map((role) => role.soreSpotId)),
    ];
    result.set(
      id,
      soreSpotIds.map((soreSpotId) => ({
        soreSpotId,
        places: entries.filter((entry) => entry.soreSpotId === soreSpotId),
      })),
    );
  }
  return result;
}

const bindingOf = (places: readonly SoreSpotPlaces[] | undefined): PlaceRepository[][] =>
  (places ?? []).map((each) => each.places);

/**
 * The reason as one reader may see it. Every sore spot decides, but a repository still awaited
 * is named only when a sore spot this reader may read names it; the rest are counted, never
 * named. With no reader (the stored record), none is named.
 */
function shownReason(
  reason: UnclearChange,
  places: readonly SoreSpotPlaces[],
  readable: ReadonlySet<string>,
): UnclearChange {
  if (reason.why !== 'partial') return reason;
  const nameable = places
    .filter((each) => readable.has(each.soreSpotId))
    .flatMap((each) => each.places.map((place) => place.repository));
  const shown = reason.missing.filter((repository) => nameable.includes(repository));
  return { why: 'partial', missing: shown, hidden: reason.missing.length - shown.length };
}

/**
 * Records evidence E5 for each done follow-up whose change records say something new, and
 * returns their ids. Evidence a pipeline or a person wrote keeps its precedence.
 */
async function recordChangeEvidence(followUpIds: readonly string[], changes: Changes) {
  const ids = followUpIds.filter((id) => changes.has(id));
  if (ids.length === 0) return [];
  const [items, held, places] = await Promise.all([
    findWorkItems(ids),
    latestEvidence(ids),
    placesOf(ids),
  ]);
  const heldById = new Map(held.map((row) => [row.workItemId, row]));
  const recorded: string[] = [];
  for (const item of items.filter((each) => each.statusCategory === 'done' && !each.declined)) {
    const verdict = changeVerdict(changes.get(item.id) ?? [], bindingOf(places.get(item.id)), {
      doneAt: item.doneAt,
      reopenedAt: item.reopenedAt,
    });
    if (!verdict) continue;
    const held = heldById.get(item.id);
    // Dated by the change's resolution, so a change long before Done heals nothing on its own.
    const dated = datedChangeEvidence(verdict, held, item.doneAt);
    if (!dated || !recordsChangeEvidence(held, { state: dated.state, change: verdict.change }))
      continue;
    if (!finishedSinceReopening(verdict.change, item.reopenedAt)) continue;
    await recordEvidence({
      workItemId: item.id,
      kind: 'E5',
      state: dated.state,
      readHow:
        dated.state === 'unclear'
          ? unclearChangeWords(verdict.change, {
              ...dated,
              ...(dated.reason ? { reason: shownReason(dated.reason, [], new Set()) } : {}),
            })
          : changeVerdictWords(verdict.change, dated.state),
      deploymentSeq: changeSeq(verdict.change),
      world: item.world,
      at: dated.at,
    });
    recorded.push(item.id);
  }
  return recorded;
}

/**
 * Proposes the repositories a sore spot's fix and follow-ups were deployed from. Proposed
 * places warn nobody until the owner approves them; one already decided is never proposed again.
 * A silent sore spot, or one not yet evaluated, takes nothing.
 */
async function proposeRepositories(roles: readonly WorkRoleRow[], changes: Changes) {
  const soreSpots = (await findSoreSpots([...new Set(roles.map((role) => role.soreSpotId))]))
    .filter((soreSpot) => soreSpot.world === 'real' && !isSilent(soreSpot.state))
    .map((soreSpot) => soreSpot.id);
  let added = 0;
  for (const soreSpotId of soreSpots) {
    const ofSoreSpot = roles.filter((role) => role.soreSpotId === soreSpotId);
    const read = ofSoreSpot.flatMap((role) => changes.get(role.workItemId) ?? []);
    for (const place of repositoryPlaces(read)) {
      const entry = await addEntry({
        soreSpotId,
        kind: 'repo',
        repository: place.repository,
        label: place.repository,
        reason: place.reason,
        source: 'deployment',
        status: 'proposed',
      });
      if (entry) added += 1;
    }
  }
  return added;
}

/** The sore spots, among these places, the person reading may read; none for the app. */
async function readableOf(
  places: ReadonlyMap<string, SoreSpotPlaces[]>,
  as: As,
): Promise<Set<string>> {
  if (as !== 'user') return new Set();
  const ids = [...new Set([...places.values()].flat().map((each) => each.soreSpotId))];
  return readableIds(await findSoreSpots(ids));
}

async function linesOf(changes: Changes, as: As): Promise<string[]> {
  const ids = [...changes.keys()];
  const [items, places] = await Promise.all([findWorkItems(ids), placesOf(ids)]);
  const readable = await readableOf(places, as);
  return items.map((item) => {
    const read = changes.get(item.id) ?? [];
    const of = places.get(item.id) ?? [];
    const verdict = changeVerdict(read, bindingOf(of), {
      doneAt: item.doneAt,
      reopenedAt: item.reopenedAt,
    });
    const words = !verdict
      ? unfinishedChangesWords(read)
      : verdict.state === 'unclear'
        ? unclearChangeWords(verdict.change, { reason: shownReason(verdict.reason, of, readable) })
        : changeVerdictWords(verdict.change, verdict.state);
    return `${item.itemKey} · ${words}`;
  });
}

export interface ChangeReading {
  /** Follow-ups whose evidence this reading changed. */
  evidenceFor: string[];
  /** Repository places newly proposed. */
  proposed: number;
  /** One line per work item with change records: "PLAT-12 · Deployed to Test by ITO-179; ...". */
  lines: string[];
  /** The records could not be read. Nothing was recorded, and nothing is claimed. */
  failed: boolean;
}

const NOTHING: ChangeReading = { evidenceFor: [], proposed: 0, lines: [], failed: false };

/**
 * Reads the change records of these sore spots' fixes and follow-ups, records what is new as
 * evidence and as proposed places, and says what it read. A failed read changes nothing.
 */
export async function noteChangeRecords(
  soreSpotIds: readonly string[],
  as: As,
): Promise<ChangeReading> {
  try {
    const roles = (await listRolesOf(soreSpotIds)).filter((role) => READ.has(role.role));
    const changes = await readParsed([...new Set(roles.map((role) => role.workItemId))], as);
    if (changes.size === 0) return NOTHING;
    const followUpIds = roles
      .filter((role) => EVIDENCE.has(role.role))
      .map((role) => role.workItemId);
    const evidenceFor = await recordChangeEvidence([...new Set(followUpIds)], changes);
    const proposed = await proposeRepositories(roles, changes);
    return { evidenceFor, proposed, lines: await linesOf(changes, as), failed: false };
  } catch (error) {
    console.warn('change records unread', error instanceof Error ? error.message : error);
    return { ...NOTHING, failed: true };
  }
}

/**
 * The pulse's question for follow-ups a change record left short of production: has one
 * reached it since? Returns the follow-ups whose evidence changed. A failed read changes nothing.
 */
export async function watchChangeRecords(followUpIds: readonly string[]): Promise<string[]> {
  if (followUpIds.length === 0) return [];
  try {
    return await recordChangeEvidence(followUpIds, await readParsed(followUpIds, 'app'));
  } catch (error) {
    console.warn('change records unread', error instanceof Error ? error.message : error);
    return [];
  }
}
