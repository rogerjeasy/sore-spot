/**
 * The weekly digest (architecture, section 11.5; off by default). Once a week, each real
 * follow-up that cost something tells its assignee and watchers, by Jira's own email, what
 * its week was. One email per follow-up per week, however often the schedule fires.
 */
import { days, plural, times } from '../../shared/format';
import type { FollowUpPressure } from '../../shared/views/pressure';
import { claimOnce } from '../store/support/claims';
import { readSettings } from '../store/support/settings';
import { requestChange } from '../writer/effects';
import { loadPressure } from './pressure';

/** At most this many emails a week: the top of the board. */
const DIGEST_LIMIT = 20;

/** The Monday of this week, as YYYY-MM-DD: the digest's name for the week. */
function weekOf(now: Date): string {
  const monday = new Date(now);
  monday.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

const costs = (row: FollowUpPressure): boolean => row.runInto > 0 || row.workWaiting > 0;

function digestLines(row: FollowUpPressure): string[] {
  return [
    `${row.followUp.key} ${row.followUp.title} is still open, after ${days(row.ageDays)}.`,
    `In the last 30 days it was run into ${times(row.runInto)}, by ${plural(row.byPeople, 'person', 'people')} and ${plural(row.byAgents, 'agent')}. ${plural(row.plansChanged, 'plan')} changed because of it.`,
    `${plural(row.workWaiting, 'work item')} ${row.workWaiting === 1 ? 'waits' : 'wait'} for it, and it would heal ${plural(row.incidents, 'incident')}.`,
    `It ranks ${row.rank} of ${row.of} on Sore Spot's board.`,
    'You receive this because you are assigned to it or watch it. A Jira admin can switch the weekly digest off in Sore Spot’s rules.',
  ];
}

export async function sendWeeklyDigest(now = new Date()): Promise<number> {
  const settings = await readSettings();
  if (!settings.weeklyDigest) return 0;
  const week = weekOf(now);
  // Sample follow-ups belong to invented people: only real work is written to.
  const book = await loadPressure('real', settings, now);
  const rows = book.rows.filter(costs).slice(0, DIGEST_LIMIT);
  for (const row of rows) {
    if (!(await claimOnce(`digest:${week}:${row.followUp.id}`))) continue;
    await requestChange(
      {
        kind: 'notify',
        issueId: row.followUp.id,
        subject: `Sore Spot: the week of ${row.followUp.key}`,
        lines: digestLines(row),
      },
      `digest:${week}`,
    );
  }
  return rows.length;
}
