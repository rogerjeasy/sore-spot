/** How a card says which part of the change touched the sore spot. One wording everywhere. */
import type { FootprintKind } from './domain';
import type { MatchedPlace } from './views/card';

const WORDS: Record<FootprintKind, (place: string) => string> = {
  file: (place) => `the file ${place}`,
  rhyme: (place) => `the file ${place}, where the same cause lives`,
  service: (place) => `the service ${place}, named on the work item`,
};

export const placeWords = (place: MatchedPlace): string => WORDS[place.kind](place.place);

/** A file where the incident happened is said first, then same-cause files, then services. */
const ORDER: readonly FootprintKind[] = ['file', 'rhyme', 'service'];

const inOrder = (places: readonly MatchedPlace[]): MatchedPlace[] =>
  [...places].sort(
    (a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.place.localeCompare(b.place),
  );

/** "the file jobs/refunds.py, where the same cause lives · the service Payments, named on the work item" */
export const matchedLine = (places: readonly MatchedPlace[]): string =>
  inOrder(places).map(placeWords).join(' · ');
