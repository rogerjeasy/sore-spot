/**
 * How a follow-up's incident coming back is said. Repeats are matched by title, so they are
 * counted as separate days (core/recurrence, episodes) with every alert beside them, and with
 * a doubt when one title came more than 20 times in 30 days.
 */
import { plural, times } from './format';
import type { FollowUpPressure } from './views/pressure';

/**
 * How a recurrence was counted: by title, always, and with a doubt when one title came more
 * than 20 times in 30 days (core/recurrence, ALERT_LIKE).
 */
export const matchedByTitle = (alertLike?: boolean): string =>
  alertLike ? 'matched by title; may be one alert repeating' : 'matched by title';

type CameBackCounts = Pick<FollowUpPressure, 'cameBack' | 'cameBackAlerts' | 'cameBackAlertLike'>;

const DOUBT = '; may be one alert repeating';

const separateDays = (count: number): string =>
  count === 1 ? 'on 1 day' : `on ${count} separate days`;

/**
 * "came back on 4 separate days (161 alerts with the same title)": repeats by title are counted
 * as separate days (core/recurrence, episodes), with every alert beside them, and the doubt
 * kept when one title still came more than 20 times in 30 days. A reading taken before days
 * were counted has no alerts, and is said the way it was counted.
 */
export function cameBackLine(counts: CameBackCounts, since = ''): string {
  if (counts.cameBackAlerts === undefined)
    return `came back ${times(counts.cameBack)}${since} (${matchedByTitle(counts.cameBackAlertLike)})`;
  const doubt = counts.cameBackAlertLike ? DOUBT : '';
  return `came back ${separateDays(counts.cameBack)}${since} (${plural(counts.cameBackAlerts, 'alert')} with the same title${doubt})`;
}

/** The same for a narrow cell: a lozenge, and a quiet note under it. */
export function cameBackShort(counts: CameBackCounts): { lozenge: string; note: string } {
  if (counts.cameBackAlerts === undefined)
    return {
      lozenge: `came back ${counts.cameBack}×`,
      note: matchedByTitle(counts.cameBackAlertLike),
    };
  return {
    lozenge: `came back on ${plural(counts.cameBack, 'day')}`,
    note: `${plural(counts.cameBackAlerts, 'alert')} with the same title${counts.cameBackAlertLike ? DOUBT : ''}`,
  };
}

/** The incidents behind a follow-up's came-back count, opened from the count itself. */
export const CAME_BACK_ROWS = {
  /** Names its row, since UI Kit's Button takes no label of its own. */
  button: (key: string): string => `Which incidents, for ${key}`,
  title: 'Incidents with the same title, since the follow-up opened',
  lead: 'Matched by title once numbers and tags are taken out. Incidents within 24 hours of each other count as one day.',
  counted: (days: number, alerts: number): string =>
    `${days === 1 ? '1 day' : `${days} separate days`}, ${alerts === 1 ? '1 alert' : `${alerts} alerts`} with the same title.`,
  notListed: (count: number): string =>
    `${count === 1 ? '1 more is' : `${count} more are`} counted and not listed: you may not open ${count === 1 ? 'it' : 'them'} in Jira, or ${count === 1 ? 'it is' : 'they are'} older than the newest 30.`,
  none: 'None of them is listed: you may not open them in Jira.',
} as const;
