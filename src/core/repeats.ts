/**
 * Repeats (description, section 10.12): a new incident on code that already carried a sore
 * spot. Two sore spots repeat when an approved file or same-cause place of the later one is
 * also an approved place of an earlier one. Services are left out: a service is broad, and
 * every payments incident shares "Payments". Computed on reading, never stored.
 */

export interface RepeatSubject {
  id: string;
  occurredAt: string;
}

export interface RepeatPlace {
  soreSpotId: string;
  /** The normalised path. The repository is left out: a renamed remote is the same code. */
  path: string;
}

export interface Repeat {
  laterId: string;
  earlierId: string;
  /** The places the two share, in path order. */
  paths: string[];
}

function soreSpotsByPath(places: readonly RepeatPlace[]): Map<string, Set<string>> {
  const byPath = new Map<string, Set<string>>();
  for (const { path, soreSpotId } of places) {
    byPath.set(path, (byPath.get(path) ?? new Set()).add(soreSpotId));
  }
  return byPath;
}

/** Every pair of a later sore spot and an earlier one that share a place, newest first. */
export function findRepeats(
  subjects: readonly RepeatSubject[],
  places: readonly RepeatPlace[],
): Repeat[] {
  const when = new Map(subjects.map((subject) => [subject.id, subject.occurredAt]));
  const shared = new Map<string, Repeat>();
  for (const [path, ids] of soreSpotsByPath(places)) {
    const ordered = [...ids]
      .filter((id) => when.has(id))
      .sort((a, b) => (when.get(a) ?? '').localeCompare(when.get(b) ?? ''));
    ordered.forEach((laterId, index) => {
      for (const earlierId of ordered.slice(0, index)) {
        const key = `${laterId}|${earlierId}`;
        const pair = shared.get(key) ?? { laterId, earlierId, paths: [] };
        shared.set(key, { ...pair, paths: [...pair.paths, path].sort() });
      }
    });
  }
  return [...shared.values()].sort((a, b) =>
    (when.get(b.laterId) ?? '').localeCompare(when.get(a.laterId) ?? ''),
  );
}
