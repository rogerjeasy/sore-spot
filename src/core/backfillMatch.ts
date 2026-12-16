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

/** How the commits are named in the review and the history: "past commits naming T216140". */
export const backfillLine = (named: NamedBy, repository: string): string =>
  `past commits naming ${named.key ?? named.ref ?? 'a work item'} in ${repository}`;
