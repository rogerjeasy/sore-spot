/**
 * A loaded sample world is stored with its story's dates moved forward by whole days, so that
 * ages and 30-day counts read as on the story's last day. A screen never shows a moved date: a
 * date from the story is moved back to the day it was, and a date after the load is a live
 * event, shown as it happened. Where the two meet, as in "open for", only the days are said.
 */
import { DAY_MS } from './domain';
import type { BoardView, HistoryItem } from './views/board';
import type { WaitingItem } from './views/pressure';
import type { HealingReceipt } from './views/receipt';
import type { ReviewListItem, ReviewView } from './views/review';

export interface ReplayClock {
  /** How many whole days the story's dates were moved forward. */
  shiftDays: number;
  /** When the world was loaded: every story date is before it, every live event after. */
  loadedAt: string;
}

const time = (iso: string): number => new Date(iso).getTime();

/** A date the loader moved: it belongs to the story, not to anything that happened since. */
export const isStoryDate = (iso: string, clock: ReplayClock): boolean =>
  time(iso) < time(clock.loadedAt);

/** The story's own clock: a moved date moved back, without asking whether it was moved. */
export const storyDate = (iso: string, clock: ReplayClock): string =>
  new Date(time(iso) - clock.shiftDays * DAY_MS).toISOString();

/** The date as it happened: a story date moved back, a live event as it is. */
export function realDate(iso: string, clock: ReplayClock | undefined): string {
  if (!clock || !iso || Number.isNaN(time(iso))) return iso;
  return isStoryDate(iso, clock) ? storyDate(iso, clock) : iso;
}

/** The same, for a date that may be absent. */
export const realDateOf = (
  iso: string | undefined,
  clock: ReplayClock | undefined,
): string | undefined => (iso === undefined ? undefined : realDate(iso, clock));

/**
 * A receipt with its dates as they happened. A replayed incident that healed live has its
 * two dates on two clocks, years apart, while its days are counted on one: it says the days.
 */
export function realReceipt(
  receipt: HealingReceipt,
  clock: ReplayClock | undefined,
): HealingReceipt {
  if (!clock) return receipt;
  const apart = isStoryDate(receipt.occurredAt, clock) !== isStoryDate(receipt.healedAt, clock);
  return {
    ...receipt,
    occurredAt: realDate(receipt.occurredAt, clock),
    healedAt: realDate(receipt.healedAt, clock),
    reinjured: receipt.reinjured && {
      ...receipt.reinjured,
      occurredAt: realDate(receipt.reinjured.occurredAt, clock),
    },
    daysOnly: apart || undefined,
  };
}

/** A review page with every date as it happened. */
export function realReview(view: ReviewView, clock: ReplayClock | undefined): ReviewView {
  if (!clock) return view;
  const real = (iso: string) => realDate(iso, clock);
  const latest = view.drafting.latest;
  return {
    ...view,
    incident: { ...view.incident, occurredAt: real(view.incident.occurredAt) },
    history: view.history.map((entry) => ({ ...entry, at: real(entry.at) })),
    places: view.places.map((place) => ({ ...place, addedAt: real(place.addedAt) })),
    renames: view.renames.map((rename) => ({ ...rename, at: real(rename.at) })),
    words: { ...view.words, approvedAt: realDateOf(view.words.approvedAt, clock) },
    drafting: { ...view.drafting, latest: latest && { ...latest, at: real(latest.at) } },
    decided: view.decided && { ...view.decided, until: realDateOf(view.decided.until, clock) },
    receipt: view.receipt && realReceipt(view.receipt, clock),
  };
}

const realListItem = <T extends ReviewListItem>(item: T, clock: ReplayClock): T => ({
  ...item,
  incident: { ...item.incident, occurredAt: realDate(item.incident.occurredAt, clock) },
});

const realWaiting = (item: WaitingItem, clock: ReplayClock): WaitingItem => ({
  ...item,
  since: realDate(item.since, clock),
});

const realHistoryItem = (item: HistoryItem, clock: ReplayClock): HistoryItem => ({
  ...realListItem(item, clock),
  healedAt: realDate(item.healedAt, clock),
  receipt: item.receipt && realReceipt(item.receipt, clock),
});

/**
 * The board with every date as it happened. The debt chart is counted week by week on the
 * story's clock, so all of its weeks are moved back together.
 */
export function realBoard(view: BoardView, clock: ReplayClock | undefined): BoardView {
  if (!clock) return view;
  const item = <T extends ReviewListItem>(each: T) => realListItem(each, clock);
  return {
    ...view,
    waiting: view.waiting.map((each) => realWaiting(each, clock)),
    toReview: view.toReview.map(item),
    open: view.open.map(item),
    history: view.history.map((each) => realHistoryItem(each, clock)),
    repeats: view.repeats.map((repeat) => ({
      ...repeat,
      later: item(repeat.later),
      earlier: item(repeat.earlier),
      reinjured: repeat.reinjured && {
        ...repeat.reinjured,
        healedAt: realDate(repeat.reinjured.healedAt, clock),
      },
    })),
    attention: {
      ...view.attention,
      noisy: view.attention.noisy.map((each) => ({ ...each, soreSpot: item(each.soreSpot) })),
      staleFiles: view.attention.staleFiles.map((each) => ({
        ...each,
        soreSpot: item(each.soreSpot),
      })),
      pending: view.attention.pending.map((each) => ({
        ...each,
        since: realDate(each.since, clock),
      })),
    },
    debt: view.debt.map((point) => ({ ...point, weekEnd: storyDate(point.weekEnd, clock) })),
  };
}
