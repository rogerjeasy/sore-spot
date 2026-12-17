/**
 * How one ranked follow-up compares with its neighbour, on the measure of the published rule
 * that separates them: the incidents that share it, the days its incident came back, the work
 * waiting on it, its hits in 30 days, and last its age. Computed from the counts, never written
 * by hand, and in the tie-break's own words where age alone decided ("Above X by age only").
 */
import { age, plural, times } from './format';
import { aheadByAgeLine } from './tableWords';
import type { FollowUpPressure } from './views/pressure';

type Compared = Pick<
  FollowUpPressure,
  'followUp' | 'incidents' | 'cameBack' | 'workWaiting' | 'runInto' | 'ageDays'
> &
  Partial<Pick<FollowUpPressure, 'rank' | 'of' | 'labelCheck'>>;

type CountMeasure = 'incidents' | 'cameBack' | 'workWaiting' | 'runInto';

interface MeasureWords {
  /** "because …": said of the row itself. */
  because: (n: number) => string;
  /** "below X, …": said of the row above it. */
  whose: (n: number) => string;
  /** "against …": the other row's count. */
  against: (n: number) => string;
  /** The measure's short name, for a narrow row. */
  short: string;
}

const days = (n: number): string => (n === 1 ? 'on 1 day' : `on ${n} separate days`);

const MEASURES: Record<CountMeasure, MeasureWords> = {
  incidents: {
    because: (n) => `${plural(n, 'incident')} share it`,
    whose: (n) => `which ${plural(n, 'incident')} share`,
    against: (n) => plural(n, 'incident'),
    short: 'incidents',
  },
  cameBack: {
    because: (n) => `its incident came back ${days(n)}`,
    whose: (n) => `whose incident came back ${days(n)}`,
    against: (n) => (n ? plural(n, 'day') : 'none'),
    short: 'days it came back',
  },
  workWaiting: {
    because: (n) => `${plural(n, 'work item')} ${n === 1 ? 'waits' : 'wait'} on it`,
    whose: (n) => `on which ${plural(n, 'work item')} ${n === 1 ? 'waits' : 'wait'}`,
    against: (n) => (n ? plural(n, 'work item') : 'none'),
    short: 'work waiting',
  },
  runInto: {
    because: (n) => `its code was hit ${times(n)} in 30 days`,
    whose: (n) => `whose code was hit ${times(n)} in 30 days`,
    against: (n) => (n ? times(n) : 'none'),
    short: 'hits',
  },
};

const ORDER: readonly CountMeasure[] = ['incidents', 'cameBack', 'workWaiting', 'runInto'];

/** The first measure of the rule on which the two differ; none when only age is left. */
const separating = (a: Compared, b: Compared): CountMeasure | undefined =>
  ORDER.find((measure) => a[measure] !== b[measure]);

const prefixOf = (row: Compared, index: number, count: number): string =>
  row.labelCheck?.replace(/\.$/, '') ?? `Ranks ${row.rank || index + 1} of ${row.of || count}`;

/**
 * One sentence for a follow-up's own page: how it compares with the next one down, or, for the
 * last, with the one above it.
 */
export function rankComparison(rows: readonly Compared[], index: number): string {
  const row = rows[index];
  if (!row) return '';
  if (rows.length === 1) return 'The only unfinished follow-up.';
  const prefix = prefixOf(row, index, rows.length);
  const below = rows[index + 1];
  if (below) {
    const measure = separating(row, below);
    if (!measure)
      return `${prefix}: above ${below.followUp.key} by age only, open ${age(row.ageDays)} against ${age(below.ageDays)}.`;
    const words = MEASURES[measure];
    return `${prefix}: above ${below.followUp.key} because ${words.because(row[measure])}, against ${words.against(below[measure])} for ${below.followUp.key}.`;
  }
  const above = rows[index - 1] as Compared;
  const measure = separating(above, row);
  if (!measure)
    return `${prefix}: below ${above.followUp.key} by age only, open ${age(row.ageDays)} against ${age(above.ageDays)}.`;
  const words = MEASURES[measure];
  return `${prefix}: below ${above.followUp.key}, ${words.whose(above[measure])}, against ${words.against(row[measure])} for this one.`;
}

/** The same, short, for a row on the dashboard: "Above WMR-16 on hits: 10 against 2". */
export function rowReason(rows: readonly Compared[], index: number): string {
  const row = rows[index];
  if (!row || rows.length === 1) return '';
  const below = rows[index + 1];
  const other = below ?? (rows[index - 1] as Compared);
  const where = below ? 'Above' : 'Below';
  const measure = below ? separating(row, below) : separating(other, row);
  if (!measure)
    return below ? aheadByAgeLine(below.followUp.key) : `Below ${other.followUp.key} by age only`;
  return `${where} ${other.followUp.key} on ${MEASURES[measure].short}: ${row[measure]} against ${other[measure]}`;
}
