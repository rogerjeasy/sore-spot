/** The first half of a check: which sore spots does this change touch? */
import type { FootprintFact } from '../../core/matcher';
import { isPlanningMatch, matchFootprint, repositoryKeysOf } from '../../core/matcher';
import { normalizePath, serviceKey } from '../../core/paths';
import { isSilent } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import { approvedRenamesAt } from '../store/catalogue/renames';
import { candidateEntries, entriesByIds } from '../store/catalogue/footprint';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { touchesOfChange } from '../store/ledger/touches';
import type { FootprintEntryRow, SoreSpotWithState } from '../store/rows';
import { changeKeyOf } from './changes';
import type { NamedWorkItem } from './workItems';

export interface Places {
  repository?: string;
  paths: readonly string[];
}

export interface Found {
  soreSpot: SoreSpotWithState;
  /** The footprint entries the change touched. Empty when it is here for another reason. */
  entries: FootprintEntryRow[];
  /** The change is itself a follow-up of this sore spot. */
  isCure: boolean;
  /**
   * The change only names a sore service, or is in a sore repository with no file named
   * (matched by repository only), and no check has found a sore file for it.
   * This is the planning moment: the card is a note, and nothing is counted or asked.
   */
  planningOnly: boolean;
}

export interface Touched {
  found: Found[];
  /** Healed sore spots on the same places, or of this work item: silent, never counted. */
  healed: SoreSpotWithState[];
  matchedByPathOnly: boolean;
  /** A bare repository name matched more than one owner's repository (core/matcher.ts). */
  ambiguousRepository: boolean;
}

const toFact = (entry: FootprintEntryRow): FootprintFact => ({ ...entry, entryId: entry.id });

/** Entries at these paths, and entries whose file was renamed to one of them. */
async function candidatesAt(
  paths: readonly string[],
  serviceKeys: readonly string[],
  repository?: string,
): Promise<{ entries: FootprintEntryRow[]; facts: FootprintFact[] }> {
  const [direct, aliases] = await Promise.all([
    candidateEntries(paths, serviceKeys, repositoryKeysOf(repository)),
    approvedRenamesAt(paths),
  ]);
  // Only an approved entry is matched, at its old path or its new one.
  const renamed = (await entriesByIds(aliases.map((alias) => alias.entryId))).filter(
    (entry) => entry.status === 'approved',
  );
  const renamedById = new Map(renamed.map((entry) => [entry.id, entry]));
  // A renamed entry is matched at its new path, in the repository the rename named.
  const aliasFacts = aliases.flatMap((alias) => {
    const entry = renamedById.get(alias.entryId);
    if (!entry) return [];
    return [
      { ...toFact(entry), path: alias.path, repository: alias.repository ?? entry.repository },
    ];
  });
  return { entries: [...direct, ...renamed], facts: [...direct.map(toFact), ...aliasFacts] };
}

/** The sore spots this very work item would heal, and those an earlier check of it found. */
async function knownOf(
  change: NamedWorkItem | undefined,
): Promise<{ cure: Set<string>; earlier: string[] }> {
  if (!change) return { cure: new Set(), earlier: [] };
  const [roles, touches] = await Promise.all([
    listRolesOfWorkItems([change.item.id]),
    touchesOfChange(changeKeyOf(change.item.id)),
  ]);
  // Only a follow-up the owner approved is the cure. One the marking rule linked on its own
  // stays proposed until the owner reviews it, and the change asks like any other.
  const followUpOf = roles
    .filter((role) => role.role === 'follow_up' && role.status === 'approved')
    .map((role) => role.soreSpotId);
  return { cure: new Set(followUpOf), earlier: touches.map((touch) => touch.soreSpotId) };
}

export async function findTouched(
  places: Places,
  change: NamedWorkItem | undefined,
  settings: EffectiveSettings,
): Promise<Touched> {
  const paths = places.paths.map(normalizePath);
  const services = change?.services ?? [];
  const [candidates, known] = await Promise.all([
    candidatesAt(paths, services.map(serviceKey), places.repository),
    knownOf(change),
  ]);
  const result = matchFootprint(
    candidates.facts,
    { repository: places.repository, paths, services },
    settings.silentFiles,
  );
  const matched = new Map(result.matches.map((match) => [match.soreSpotId, match.entries]));
  const entryById = new Map(candidates.entries.map((entry) => [entry.id, entry]));
  const soreSpots = await findSoreSpots([
    ...new Set([...matched.keys(), ...known.cure, ...known.earlier]),
  ]);
  const found = soreSpots
    // Healed and retired sore spots are silent.
    .filter((soreSpot) => !isSilent(soreSpot.state))
    .map((soreSpot): Found => {
      const facts = matched.get(soreSpot.id) ?? [];
      const ids = [...new Set(facts.map((fact) => fact.entryId))];
      const entries = ids.flatMap((id) => entryById.get(id) ?? []);
      const touchedBefore = known.earlier.includes(soreSpot.id);
      return {
        soreSpot,
        entries,
        isCure: known.cure.has(soreSpot.id) && soreSpot.state === 'open',
        planningOnly: !touchedBefore && isPlanningMatch(entries),
      };
    });
  const healed = soreSpots.filter((soreSpot) => soreSpot.state === 'healed');
  return {
    found,
    healed,
    matchedByPathOnly: result.matchedByPathOnly,
    ambiguousRepository: result.ambiguousRepository,
  };
}
