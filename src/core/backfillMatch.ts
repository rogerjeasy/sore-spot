/**
 * Which sore spots a key from past commits names. A Jira key names a sore spot when it is the
 * incident, a fix or a follow-up of it. Another tracker's id, such as Phabricator's T216140,
 * is never looked up anywhere: it names a sore spot only when it stands as a word in the
 * summary of one of those work items, already known to Sore Spot.
 */

/** A work item Sore Spot knows, in a role of one sore spot. */
export interface KnownWorkItem {
  soreSpotId: string;
  key: string;
  title: string;
}

export interface NamedBy {
  key?: string;
  ref?: string;
}

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True when the id stands alone in the text: T216140 is in "T216140: test VCL", not T2161400. */
export function mentions(text: string, id: string): boolean {
  if (!id) return false;
  return new RegExp(`(^|[^A-Za-z0-9])${escape(id)}($|[^A-Za-z0-9])`, 'i').test(text);
}

/** The ids of the sore spots named, each once. */
export function soreSpotsNamed(named: NamedBy, known: readonly KnownWorkItem[]): string[] {
  const hits = known.filter((item) =>
    named.key ? item.key === named.key : mentions(item.title, named.ref ?? ''),
  );
  return [...new Set(hits.map((item) => item.soreSpotId))];
}

const WORD = /^[A-Za-z0-9]+$/;

/**
 * Which of many names name a sore spot at all, quickly: a key by the set of known keys, an id
 * by the set of words in known summaries, read once. Same answer as soreSpotsNamed, item by
 * item, for a preflight of thousands.
 */
export function knownNames<T extends NamedBy>(
  names: readonly T[],
  known: readonly KnownWorkItem[],
): T[] {
  const keys = new Set(known.map((item) => item.key));
  const words = new Set(
    known.flatMap((item) =>
      item.title
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean),
    ),
  );
  return names.filter((named) => {
    if (named.key) return keys.has(named.key);
    const ref = named.ref ?? '';
    if (WORD.test(ref)) return words.has(ref.toLowerCase());
    return soreSpotsNamed(named, known).length > 0;
  });
}

/** How the commits are named in the review and the history: "past commits naming T216140". */
export const backfillLine = (named: NamedBy, repository: string): string =>
  `past commits naming ${named.key ?? named.ref ?? 'a work item'} in ${repository}`;
