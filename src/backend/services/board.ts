/** The board: what hurts most, what is waiting, what awaits review, and what healed. */
import { countProposals } from './proposals';
import { isBridgePaired } from './bridgePairing';
import { backfillRan } from '../store/support/firstWeek';
import { readRecurrence } from './recurrence';
import { readDemoStatus, replayDatesFor } from '../sample/status';
import { isStaleWaiting, waitedDays } from '../../core/attention';
import { pressureSearchUrl } from '../../shared/backlogSearch';
import type { World } from '../../shared/domain';
import { DAY_MS } from '../../shared/domain';
import { realBoard } from '../../shared/replay';
import type { EffectiveSettings } from '../../shared/settings';
import type {
  BoardNumbers,
  BoardView,
  HistoryItem,
  RepeatItem,
  WorldSummary,
} from '../../shared/views/board';
import type { WaitingItem } from '../../shared/views/pressure';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItems } from '../store/catalogue/workItems';
import type { SoreSpotWithState, WaitingEntryRow } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { historyOf } from './history';
import { readSinceInstall } from './sinceInstall';
import { readNumberRows } from './numberRows';
import type { PressureBook } from './pressure';
import { loadPressure } from './pressure';
import { toWaitingRef, toWorkItemRef } from './refs';
import { toListItems } from './reviewView';
import { readAttention } from './attention';
import { readRepeats } from './repeats';
import { readStopgapNotes } from './stopgaps';
import { splitNoise } from './linkedNoise';
import type { Healing } from './receipts';
import { debtOf, heldCount, readHealing, receiptsFor } from './receipts';

const HISTORY_LIMIT = 50;

/** The third number is the count of the rows it opens, so the two can never disagree. */
/** `incidents`: one sore spot per incident, to review or open, that these follow-ups come from. */
export function numbersOf(
  book: PressureBook,
  plansChanged: number,
  incidents?: number,
): BoardNumbers {
  const ages = book.rows.map((row) => row.ageDays);
  return {
    unfinishedFollowUps: book.rows.length,
    ...(incidents === undefined ? {} : { incidents }),
    oldestDays: ages.length ? Math.max(...ages) : undefined,
    workWaiting: book.waiting.length,
    plansChanged,
  };
}

export async function toWaitingItems(entries: readonly WaitingEntryRow[]): Promise<WaitingItem[]> {
  const followUps = await findWorkItems([...new Set(entries.map((entry) => entry.followUpId))]);
  const refs = new Map(followUps.map((item) => [item.id, toWorkItemRef(item)]));
  return entries.flatMap((entry) => {
    const waitingFor = refs.get(entry.followUpId);
    if (!waitingFor) return [];
    return [
      {
        ...toWaitingRef(entry),
        since: entry.at,
        ageDays: waitedDays(entry.at),
        stale: isStaleWaiting(entry.at),
        waitingFor,
        line: entry.line,
      },
    ];
  });
}

async function toHistory(
  healed: readonly SoreSpotWithState[],
  settings: EffectiveSettings,
  healing: Healing,
): Promise<HistoryItem[]> {
  const recent = healed.slice(0, HISTORY_LIMIT);
  const [items, histories, receipts] = await Promise.all([
    toListItems(recent, settings),
    Promise.all(recent.map((soreSpot) => historyOf(soreSpot.id, settings.site.installedAt))),
    receiptsFor(recent, healing, settings),
  ]);
  return items.map((item, index) => {
    const soreSpot = recent[index] as SoreSpotWithState;
    // The entry that ended it: the healing, or the retirement.
    const healing = [...(histories[index] ?? [])]
      .reverse()
      .find((entry) => entry.state === soreSpot.state);
    const took = new Date(soreSpot.stateAt).getTime() - new Date(soreSpot.occurredAt).getTime();
    // Done in Jira is not healed: no target and no "did it hold" without a deployment.
    const ended = healing?.ended === 'deployed' ? undefined : healing?.ended;
    const deployed = ended === undefined;
    return {
      ...item,
      healedAt: soreSpot.stateAt,
      healedBy: item.restricted ? [] : (healing?.lines ?? []),
      tookDays: item.restricted ? 0 : Math.max(0, Math.round(took / DAY_MS)),
      receipt: item.restricted || !deployed ? undefined : receipts.get(soreSpot.id),
      ...(ended ? { ended } : {}),
    };
  });
}

export async function worldSummaries(): Promise<WorldSummary[]> {
  const all = await listSoreSpots();
  return (['real', 'sample'] as const).map((world) => ({
    world,
    soreSpots: all.filter((soreSpot) => soreSpot.world === world).length,
  }));
}

/** A site that holds nothing of its own, and has the sample world loaded, opens on the sample. */
export function preferredWorld(worlds: readonly WorldSummary[], asked?: World): World {
  if (asked) return asked;
  const count = (world: World) => worlds.find((summary) => summary.world === world)?.soreSpots ?? 0;
  return count('real') === 0 && count('sample') > 0 ? 'sample' : 'real';
}

/** A repeat whose earlier sore spot had healed before the later incident: it did not hold. */
function markReinjured(repeats: readonly RepeatItem[], healing: Healing): RepeatItem[] {
  return repeats.map((repeat) => {
    const found = healing.reinjuries.find(
      (each) =>
        each.earlierId === repeat.earlier.soreSpotId && each.laterId === repeat.later.soreSpotId,
    );
    const earlier = healing.soreSpots.find((each) => each.id === repeat.earlier.soreSpotId);
    return found && earlier
      ? {
          ...repeat,
          reinjured: { daysAfterHealing: found.daysAfterHealing, healedAt: earlier.stateAt },
        }
      : repeat;
  });
}

/**
 * On this site's own board: proposals waiting for the viewer, and the two facts Start here's
 * first week reads about the code host. A failure reads as not yet done.
 */
async function readSiteOwn(): Promise<Pick<BoardView, 'proposalsWaiting' | 'codeHost'>> {
  const [proposalsWaiting, paired, backfilled] = await Promise.all([
    countProposals('real').catch(() => 0),
    isBridgePaired().catch(() => false),
    backfillRan().catch(() => false),
  ]);
  return { proposalsWaiting, codeHost: { paired, backfillRan: backfilled } };
}

const byNewest = (a: SoreSpotWithState, b: SoreSpotWithState): number =>
  b.stateAt.localeCompare(a.stateAt);

/** Jira's own search for the ranked follow-ups, sorted by the two Sore Spot fields. */
const backlogOf = (settings: EffectiveSettings, ranked: PressureBook['rows']): string | undefined =>
  pressureSearchUrl(
    settings.site.pressureFields,
    ranked.map((row) => row.followUp.key.split('-')[0] ?? ''),
  );

export async function readBoard(asked?: World): Promise<BoardView> {
  const settings = await readSettings();
  const [worlds, sample] = await Promise.all([worldSummaries(), readDemoStatus('sample')]);
  const world = preferredWorld(worlds, asked);
  // Set before any line is put into words: the history's lines name dates too.
  const clock = await replayDatesFor(world);
  const [book, healing, changed, recurrence, own] = await Promise.all([
    loadPressure(world, settings, new Date(), 'viewer'),
    readHealing(world),
    readNumberRows({ kind: 'plans_changed', world }),
    world === 'real' ? readRecurrence() : Promise.resolve(undefined),
    world === 'real' ? readSiteOwn() : Promise.resolve(undefined),
  ]);
  const { ranked, linked } = splitNoise(book, settings);
  const all = healing.soreSpots;
  const inState = (state: SoreSpotWithState['state']) => all.filter((s) => s.state === state);
  const healed = inState('healed').sort(byNewest);
  // Accepted sore spots are still open business; retired ones are history, like healed ones.
  const speaking = [...inState('open'), ...inState('accepted')];
  const ended = [...healed, ...inState('retired')].sort(byNewest);
  const [waiting, toReview, open, history, stopgaps, repeats, attention, since] = await Promise.all(
    [
      toWaitingItems(book.waiting),
      toListItems(inState('proposed'), settings),
      toListItems(speaking, settings),
      toHistory(ended, settings, healing),
      readStopgapNotes(healed.slice(0, HISTORY_LIMIT)),
      readRepeats(world, settings),
      readAttention(world, settings),
      // A sample's past is moved to today, so "since install" means something on real records only.
      world === 'real' ? readSinceInstall(settings.site.installedAt, all) : undefined,
    ],
  );
  return realBoard(
    {
      world,
      worlds,
      sampleWorld: sample.world,
      numbers: numbersOf(
        { ...book, rows: ranked },
        changed.rows.length,
        toReview.length + open.length,
      ),
      sinceInstall: since,
      hurtsMost: ranked,
      linked,
      waiting,
      toReview,
      open,
      history,
      stopgaps,
      repeats: markReinjured(repeats, healing),
      attention,
      debt: debtOf(healing),
      held: heldCount(healing),
      recurrence,
      ...own,
      backlogSearch: backlogOf(settings, ranked),
      unchecked: book.unchecked || undefined,
    },
    clock,
  );
}
