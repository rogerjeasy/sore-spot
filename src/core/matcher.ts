/**
 * The matcher: which sore spots have a footprint entry at these places?
 * Matching is exact. Nothing is fuzzy, and no model is asked (architecture, section 8.3). A
 * repository is one repository however it is spelled (see sameRepository).
 */
import type { EntryStatus, FootprintKind } from '../shared/domain';
import { createSilentFileTest, normalizePath, normalizeRepository, serviceKey } from './paths';

export interface FootprintFact {
  entryId: string;
  soreSpotId: string;
  kind: FootprintKind;
  status: EntryStatus;
  repository?: string;
  path?: string;
  serviceName?: string;
  label?: string;
}

export interface Places {
  repository?: string;
  paths: readonly string[];
  services: readonly string[];
}

export interface Match {
  soreSpotId: string;
  entries: FootprintFact[];
  /** True when every matching entry is a same-cause place. */
  sameCauseOnly: boolean;
}

export interface MatchResult {
  matches: Match[];
  matchedByPathOnly: boolean;
  /**
   * The repository was named without its owner, and approved entries of more than one owner's
   * repository of that name matched at one path. Every one of them matched (fail closed); naming
   * owner/repository narrows it.
   */
  ambiguousRepository: boolean;
}

interface NormalizedPlaces {
  repository?: string;
  paths: Set<string>;
  services: Set<string>;
  /**
   * For a repository named by its name alone: the paths where approved entries of more than one
   * owner's repository of that name sit. There the bare name is ambiguous: it matches them all,
   * and the result says so.
   */
  ambiguousPaths: Set<string>;
}

function normalizePlaces(places: Places, isSilent: (path: string) => boolean): NormalizedPlaces {
  const paths = places.paths.map(normalizePath).filter((path) => path && !isSilent(path));
  return {
    repository: normalizeRepository(places.repository),
    paths: new Set(paths),
    services: new Set(places.services.map(serviceKey)),
    ambiguousPaths: new Set(),
  };
}

const isBare = (repository: string): boolean => !repository.includes('/');
const nameOf = (repository: string): string => repository.split('/').pop() ?? repository;

/**
 * Paths where a bare repository name stands for more than one owner's repository. Only approved
 * entries count: a proposed or removed one, which anyone may have added, changes nothing.
 */
function ambiguousPathsOf(entries: readonly FootprintFact[], bare: string): Set<string> {
  const owners = new Map<string, Set<string>>();
  for (const entry of entries) {
    if (entry.status !== 'approved' || (entry.kind !== 'file' && entry.kind !== 'rhyme')) continue;
    const repository = normalizeRepository(entry.repository);
    if (!entry.path || !repository || isBare(repository) || nameOf(repository) !== bare) continue;
    const path = normalizePath(entry.path);
    owners.set(path, new Set([...(owners.get(path) ?? []), repository]));
  }
  return new Set([...owners].filter(([, each]) => each.size > 1).map(([path]) => path));
}

/**
 * One repository, however it is spelled: case, a host and ".git" never matter
 * (normalizeRepository), and a name alone stands for the repository of that name, as for whole
 * repositories. Where two owners' repositories of that name sit at the same path, a bare name
 * matches both, like no repository at all: a gate that cannot tell fails closed.
 */
function sameRepository(entry: string, place: string): boolean {
  if (entry === place) return true;
  if (isBare(entry)) return !isBare(place) && nameOf(place) === entry;
  return isBare(place) && nameOf(entry) === place;
}

function fileMatches(entry: FootprintFact, places: NormalizedPlaces): boolean {
  const path = entry.path && normalizePath(entry.path);
  if (!path || !places.paths.has(path)) return false;
  const entryRepository = normalizeRepository(entry.repository);
  // With no repository on either side, paths are matched alone, and the result says so.
  if (!places.repository || !entryRepository) return true;
  return sameRepository(entryRepository, places.repository);
}

/**
 * The names under which a repository can be asked for: "acme/billing" and "billing". A
 * pipeline names a repository by its name alone, Bitbucket by its owner and name.
 */
export function repositoryKeysOf(address: string | undefined): string[] {
  const full = normalizeRepository(address);
  if (!full) return [];
  const name = full.split('/').pop() ?? full;
  return [...new Set([full, name])];
}

/**
 * A whole repository, read from a deployment record. It matches a change in that repository,
 * named by owner and name, or by its name alone where the record gave no owner. Never a path.
 */
function repositoryMatches(entry: FootprintFact, places: NormalizedPlaces): boolean {
  const wanted = normalizeRepository(entry.repository);
  if (!wanted || !places.repository) return false;
  if (wanted.includes('/')) return places.repository === wanted;
  return repositoryKeysOf(places.repository).includes(wanted);
}

function entryMatches(entry: FootprintFact, places: NormalizedPlaces): boolean {
  // A footprint entry affects matching only when its status is "approved".
  if (entry.status !== 'approved') return false;
  if (entry.kind === 'repo') return repositoryMatches(entry, places);
  if (entry.kind === 'service') {
    return entry.serviceName !== undefined && places.services.has(serviceKey(entry.serviceName));
  }
  return fileMatches(entry, places);
}

function groupBySoreSpot(entries: FootprintFact[]): Match[] {
  const groups = new Map<string, FootprintFact[]>();
  for (const entry of entries) {
    groups.set(entry.soreSpotId, [...(groups.get(entry.soreSpotId) ?? []), entry]);
  }
  // One card per incident, never one per file.
  return [...groups].map(([soreSpotId, matched]) => ({
    soreSpotId,
    entries: matched,
    sameCauseOnly: matched.every((entry) => entry.kind === 'rhyme'),
  }));
}

export function matchFootprint(
  entries: readonly FootprintFact[],
  places: Places,
  silentFiles: readonly string[] = [],
): MatchResult {
  const normalized = normalizePlaces(places, createSilentFileTest(silentFiles));
  if (normalized.repository && isBare(normalized.repository))
    normalized.ambiguousPaths = ambiguousPathsOf(entries, normalized.repository);
  const matched = entries.filter((entry) => entryMatches(entry, normalized));
  const fileHit = matched.some((entry) => entry.kind === 'file' || entry.kind === 'rhyme');
  return {
    matches: groupBySoreSpot(matched),
    matchedByPathOnly: fileHit && !normalized.repository,
    ambiguousRepository: matched.some(
      (entry) =>
        (entry.kind === 'file' || entry.kind === 'rhyme') &&
        entry.path !== undefined &&
        normalized.ambiguousPaths.has(normalizePath(entry.path)),
    ),
  };
}

/**
 * A match on services or whole repositories alone names where work is planned, not which code
 * it changes: a note for planning, shown and never counted. Empty entries are planning too.
 */
export const isPlanningMatch = (entries: ReadonlyArray<{ kind: FootprintKind }>): boolean =>
  entries.every((entry) => entry.kind === 'service' || entry.kind === 'repo');
