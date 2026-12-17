/**
 * The words under the board's debt chart. They count the way the Healed tab does: a sore spot
 * found already closed when Sore Spot was installed is "closed before Sore Spot was installed",
 * never "healed". Its dates carry the year whenever the range needs one to be read.
 */
import { formatDate, formatDayMonth, formatShortDate } from './format';
import type { DebtPoint } from './views/receipt';

/** What the rest of the board knows about install, on a site's own records. */
export interface DebtInstall {
  /** Sore spots on the Healed tab's "Closed before Sore Spot was installed" list. */
  closedBeforeInstall?: number;
  installedAt?: string;
  now?: Date;
}

const yearOf = (iso: string): string => formatDate(iso).slice(-4);

/** The year is said when the chart crosses one, or is not this year. */
export function debtNeedsYear(points: readonly DebtPoint[], now = new Date()): boolean {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return false;
  const thisYear = yearOf(now.toISOString());
  return yearOf(first.weekEnd) !== yearOf(last.weekEnd) || yearOf(last.weekEnd) !== thisYear;
}

/** An axis date: "25 Dec 2025" where the year is needed, "1 March" where it is not. */
export const debtDay = (iso: string, withYear: boolean): string =>
  withYear ? formatShortDate(iso) : formatDayMonth(iso);

/** What healed in the chart's range, split as the Healed tab splits it. */
function healedPart(total: number, install: DebtInstall): string {
  const before = Math.min(install.closedBeforeInstall ?? 0, total);
  if (before === 0 || !install.installedAt) return `${total} healed in between.`;
  const since = total - before;
  const closed = `${before} ${before === 1 ? 'was' : 'were'} closed before Sore Spot was installed on ${formatDate(install.installedAt)}`;
  return since === 0
    ? `${closed}; none has healed since.`
    : `${closed}, and ${since} healed since.`;
}

/** The trend in one sentence: what the chart says, for anyone who cannot see it. */
export function debtTrendLine(points: readonly DebtPoint[], install: DebtInstall = {}): string {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return '';
  const healed = points.reduce((sum, each) => sum + each.healed, 0);
  const direction =
    last.open === first.open ? 'the same as' : last.open < first.open ? 'down from' : 'up from';
  const from = debtNeedsYear(points, install.now)
    ? formatDate(first.weekEnd)
    : formatDayMonth(first.weekEnd);
  return `${last.open} not yet healed now, ${direction} ${first.open} on ${from}. ${healedPart(healed, install)}`;
}
