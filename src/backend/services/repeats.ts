/**
 * Repeats, read for the board (architecture, section 22): the matcher's overlap between a
 * later sore spot and an earlier one, and the ledger's record of how the earlier touches
 * were answered. Nothing new is stored. Only pairs the viewer may read both sides of are listed.
 */
import type { Repeat } from '../../core/repeats';
import { findRepeats } from '../../core/repeats';
import { normalizePath } from '../../core/paths';
import type { AnswerKind, World } from '../../shared/domain';
import { ANSWER_KINDS } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import type { RepeatItem } from '../../shared/views/board';
import type { ReviewListItem } from '../../shared/views/review';
import { listEntriesOf } from '../store/catalogue/footprint';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { currentAnswers } from '../store/ledger/answers';
import { touchesSince } from '../store/ledger/touches';
import type { FootprintEntryRow, SoreSpotWithState } from '../store/rows';
import { toListItems } from './reviewView';

/** At most this many repeats are listed. */
const REPEATS_LIMIT = 20;
const BEGINNING = '1970-01-01T00:00:00.000Z';

const isMatchingPlace = (entry: FootprintEntryRow): boolean =>
  entry.kind !== 'service' && entry.status === 'approved' && Boolean(entry.path);

/** Every repeat among these sore spots, newest first, with no limit. */
export async function allRepeatsIn(soreSpots: readonly SoreSpotWithState[]): Promise<Repeat[]> {
  const entries = await listEntriesOf(soreSpots.map((soreSpot) => soreSpot.id));
  const places = entries
    .filter(isMatchingPlace)
    .map((entry) => ({ soreSpotId: entry.soreSpotId, path: normalizePath(entry.path ?? '') }));
  return findRepeats(soreSpots, places);
}

const pairsIn = async (soreSpots: readonly SoreSpotWithState[]): Promise<Repeat[]> =>
  (await allRepeatsIn(soreSpots)).slice(0, REPEATS_LIMIT);

type Answered = { touches: number; answers: Record<AnswerKind, number> };

async function answeredOf(earlierIds: readonly string[]): Promise<Map<string, Answered>> {
  const [touches, answers] = await Promise.all([
    touchesSince(earlierIds, BEGINNING),
    currentAnswers(earlierIds),
  ]);
  const empty = (): Answered => ({
    touches: 0,
    answers: Object.fromEntries(ANSWER_KINDS.map((kind) => [kind, 0])) as Answered['answers'],
  });
  const book = new Map(earlierIds.map((id) => [id, empty()]));
  for (const touch of touches) {
    const counted = book.get(touch.soreSpotId);
    if (counted) counted.touches += 1;
  }
  for (const answer of answers) {
    const counted = book.get(answer.soreSpotId);
    if (counted) counted.answers[answer.kind] += 1;
  }
  return book;
}

/** The repeats in one world, newest first. Each story stays inside its own audience. */
export async function readRepeats(
  world: World,
  settings: EffectiveSettings,
): Promise<RepeatItem[]> {
  const soreSpots = await listSoreSpots({ world });
  const pairs = await pairsIn(soreSpots);
  if (pairs.length === 0) return [];
  const involved = soreSpots.filter((soreSpot) =>
    pairs.some((pair) => pair.laterId === soreSpot.id || pair.earlierId === soreSpot.id),
  );
  const [items, answered] = await Promise.all([
    toListItems(involved, settings),
    answeredOf([...new Set(pairs.map((pair) => pair.earlierId))]),
  ]);
  const itemOf = new Map(items.map((item) => [item.soreSpotId, item]));
  return pairs.flatMap((pair) => {
    const later = itemOf.get(pair.laterId);
    const earlier = itemOf.get(pair.earlierId);
    const counted = answered.get(pair.earlierId);
    // A story outside the viewer's audience is left out whole, counts included.
    if (!later || !earlier || !counted || later.restricted || earlier.restricted) return [];
    return [toRepeatItem(pair, later, earlier, counted)];
  });
}

function toRepeatItem(
  pair: Repeat,
  later: ReviewListItem,
  earlier: ReviewListItem,
  counted: Answered,
): RepeatItem {
  return {
    later,
    earlier,
    paths: pair.paths,
    earlierTouches: counted.touches,
    earlierAnswers: counted.answers,
  };
}
