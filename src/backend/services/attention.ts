/**
 * "Needs a look" on the board: noisy sore spots, files nobody has met for a long time, and
 * changes in Jira still pending. Read from the ledger when someone looks; nothing is stored.
 */
import { isNoisy, staleFiles } from '../../core/attention';
import type { FileSeen } from '../../core/attention';
import type { World } from '../../shared/domain';
import { isEmailOff, plainJiraError } from '../../shared/jiraErrorWords';
import { DAY_MS, PRESSURE_WINDOW_DAYS } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import type {
  AttentionView,
  NoisyItem,
  PendingEffectItem,
  StaleFilesItem,
} from '../../shared/views/board';
import type { ReviewListItem } from '../../shared/views/review';
import { isJiraAdmin } from '../jira/viewerReader';
import { listEntriesOf } from '../store/catalogue/footprint';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItems } from '../store/catalogue/workItems';
import { currentAnswers } from '../store/ledger/answers';
import { listUnwrittenEffects } from '../store/ledger/effects';
import { lastTouchPerEntry, touchesSince } from '../store/ledger/touches';
import type { EffectRow, SoreSpotWithState } from '../store/rows';
import { groupBy } from './refs';
import { toListItems } from './reviewView';

const EFFECT_WORD: Record<string, string> = {
  comment: 'A comment',
  link_waiting: 'A “waiting” link',
  unlink_waiting: 'Removing a “waiting” link',
  deployment: 'A deployment record',
  notify: 'A weekly digest email',
};

async function noisyIds(soreSpots: readonly SoreSpotWithState[]): Promise<Map<string, number>> {
  const ids = soreSpots.map((soreSpot) => soreSpot.id);
  const since = new Date(Date.now() - PRESSURE_WINDOW_DAYS * DAY_MS).toISOString();
  const [touches, answers] = await Promise.all([touchesSince(ids, since), currentAnswers(ids)]);
  const touchesOf = groupBy(touches, (touch) => touch.soreSpotId);
  const noisy = new Map<string, number>();
  for (const [id, mine] of touchesOf) {
    const changes = new Set(mine.map((touch) => touch.changeKey));
    const kinds = answers
      .filter((answer) => answer.soreSpotId === id && changes.has(answer.changeKey))
      .map((answer) => answer.kind);
    if (isNoisy(mine.length, kinds)) noisy.set(id, mine.length);
  }
  return noisy;
}

async function staleOf(soreSpots: readonly SoreSpotWithState[]): Promise<Map<string, FileSeen[]>> {
  const ids = soreSpots.map((soreSpot) => soreSpot.id);
  const [entries, last] = await Promise.all([listEntriesOf(ids), lastTouchPerEntry(ids)]);
  const lastAt = new Map(last.map((touch) => [touch.entryId, touch.lastAt]));
  const files = entries.filter((entry) => entry.kind === 'file' && entry.status === 'approved');
  const seen = files.map((entry) => ({
    soreSpotId: entry.soreSpotId,
    entryId: entry.id,
    path: entry.path ?? '',
    addedAt: entry.addedAt,
    lastTouchAt: lastAt.get(entry.id),
  }));
  const stale = new Set(staleFiles(seen).map((file) => file.entryId));
  return groupBy(
    seen.filter((file) => stale.has(file.entryId)),
    (file) => file.soreSpotId,
  );
}

/**
 * A failed effect names a work item and carries Jira's own error, which may say more than
 * the viewer may see. Only a Jira admin, who can act on it, reads the list; others the count.
 */
export async function pendingEffects(): Promise<
  Pick<AttentionView, 'pending' | 'pendingHidden' | 'emailOff'>
> {
  // An effect not yet tried is simply in the queue. One that failed is worth showing,
  // whether it will be tried again or was given up.
  const unwritten = await listUnwrittenEffects();
  // Digest emails a site with outgoing email off refused are said once, not a row each.
  const emailOff = unwritten.some((e) => e.kind === 'notify' && isEmailOff(e.lastError));
  const failed = unwritten.filter((e) => !(e.kind === 'notify' && isEmailOff(e.lastError)));
  if (failed.length === 0) return { pending: [], pendingHidden: 0, emailOff };
  if (!(await isJiraAdmin())) return { pending: [], pendingHidden: failed.length, emailOff };
  return { pending: await toPendingItems(failed), pendingHidden: 0, emailOff };
}

async function toPendingItems(failed: readonly EffectRow[]): Promise<PendingEffectItem[]> {
  const items = await findWorkItems([...new Set(failed.flatMap((e) => e.issueId ?? []))]);
  const keyOf = new Map(items.map((item) => [item.id, item.itemKey]));
  return failed.map((effect) => ({
    id: effect.id,
    what: EFFECT_WORD[effect.kind] ?? effect.kind,
    workItemKey: effect.issueId ? keyOf.get(effect.issueId) : undefined,
    attempts: effect.attempts,
    givenUp: effect.status === 'failed',
    lastError: plainJiraError(effect.lastError) || undefined,
    since: effect.createdAt,
  }));
}

/** Only sore spots the viewer may read: their counts and paths are part of the story. */
const listed = (items: readonly ReviewListItem[]) =>
  new Map(items.filter((item) => !item.restricted).map((item) => [item.soreSpotId, item]));

export async function readAttention(
  world: World,
  settings: EffectiveSettings,
): Promise<AttentionView> {
  const open = await listSoreSpots({ world, states: ['open'] });
  const [noisy, stale, pending] = await Promise.all([
    noisyIds(open),
    staleOf(open),
    pendingEffects(),
  ]);
  const involved = open.filter((soreSpot) => noisy.has(soreSpot.id) || stale.has(soreSpot.id));
  const itemOf = listed(await toListItems(involved, settings));
  const noisyItems: NoisyItem[] = [...noisy].flatMap(([id, touches]) => {
    const soreSpot = itemOf.get(id);
    return soreSpot ? [{ soreSpot, touches }] : [];
  });
  const staleItems: StaleFilesItem[] = [...stale].flatMap(([id, files]) => {
    const soreSpot = itemOf.get(id);
    if (!soreSpot) return [];
    return [{ soreSpot, paths: files.map((file) => file.path), count: files.length }];
  });
  return { noisy: noisyItems, staleFiles: staleItems, ...pending };
}
