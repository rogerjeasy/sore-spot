/** How a card says which part of the change touched the sore spot. One wording everywhere. */
import type { FootprintKind } from './domain';
import type { MatchedPlace } from './views/card';
import { REPOSITORY_PLACE } from './words';

const WORDS: Record<FootprintKind, (place: string) => string> = {
  file: (place) => `the file ${place}`,
  rhyme: (place) => `the file ${place}, where the same cause lives`,
  service: (place) => `the service ${place}, named on the work item`,
  repo: (place) => `the repository ${place} (${REPOSITORY_PLACE.matchedOnly.toLowerCase()})`,
};

/** A repository place has no path: its name is kept as its label. */
const nameOf = (place: MatchedPlace): string =>
  place.kind === 'repo' ? place.label || place.place || 'named by a deployment' : place.place;

export const placeWords = (place: MatchedPlace): string => WORDS[place.kind](nameOf(place));

/**
 * A file where the incident happened is said first, then same-cause files, then services,
 * then whole repositories.
 */
const ORDER: readonly FootprintKind[] = ['file', 'rhyme', 'service', 'repo'];

const inOrder = (places: readonly MatchedPlace[]): MatchedPlace[] =>
  [...places].sort(
    (a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || nameOf(a).localeCompare(nameOf(b)),
  );

/** "the file jobs/refunds.py, where the same cause lives · the service Payments, named on the work item" */
export const matchedLine = (places: readonly MatchedPlace[]): string =>
  inOrder(places).map(placeWords).join(' · ');
