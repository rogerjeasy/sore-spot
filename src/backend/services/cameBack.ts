/**
 * What came back since each follow-up opened, read from the last measure of the site's
 * recurring incidents (./recurrence): the counts the ranking uses, and the incidents behind
 * one count, cut down to what the viewer may open.
 */
import type { CameBackRows, MatchedIncident, RecurrenceView } from '../../shared/views/recurrence';
import { readSettings, readSnapshot } from '../store/support/settings';
import { browsableIncidents } from './readers';
import { MATCHED_SNAPSHOT, SNAPSHOT, visibleToViewer } from './recurrence';

export interface CameBack {
  /**
   * Per follow-up, what came back since it opened: separate days, or on a reading taken
   * before days were counted, every incident.
   */
  counts: Record<string, number>;
  /** Per follow-up, every incident that came back. Absent on an older reading. */
  alerts?: Record<string, number>;
  /** Follow-ups whose count may be one alert repeating. */
  alertLike: ReadonlySet<string>;
}

/** The came-back counts only, for ranking, which every viewer of the board already shares. */
export async function readCameBack(): Promise<CameBack> {
  const view = await readSnapshot<RecurrenceView>(SNAPSHOT);
  const alertLike = new Set(view?.alertLike ?? []);
  if (view?.episodesByFollowUp)
    return { counts: view.episodesByFollowUp, alerts: view.byFollowUp, alertLike };
  return { counts: view?.byFollowUp ?? {}, alertLike };
}

/**
 * The incidents behind one follow-up's came-back count, with their keys and dates: only
 * those the viewer may open in Jira, asked of Jira as the viewer. The rest are counted.
 */
export async function readCameBackRows(followUpId: string): Promise<CameBackRows> {
  const [view, matched, settings] = await Promise.all([
    readSnapshot<RecurrenceView>(SNAPSHOT),
    readSnapshot<Record<string, MatchedIncident[]>>(MATCHED_SNAPSHOT),
    readSettings(),
  ]);
  const alerts = view?.byFollowUp[followUpId] ?? 0;
  const counts = {
    followUpId,
    episodes: view?.episodesByFollowUp?.[followUpId] ?? alerts,
    alerts,
    alertLike: (view?.alertLike ?? []).includes(followUpId),
  };
  // A follow-up the viewer may not open has no count to explain to them.
  const seen = await browsableIncidents([followUpId]);
  if (!seen.has(followUpId)) return { ...counts, episodes: 0, alerts: 0, rows: [], notListed: 0 };
  if (settings.defaultAudience === 'limited') return { ...counts, rows: [], notListed: alerts };
  const kept = matched?.[followUpId] ?? [];
  const visible = await visibleToViewer(kept.map((row) => row.key));
  const rows = kept.filter((row) => visible.has(row.key));
  return { ...counts, rows, notListed: Math.max(0, alerts - rows.length) };
}
