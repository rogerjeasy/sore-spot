/** The card on the narrow panel: one thought per sentence, one follow-up and how many more. */
import { describe, expect, it } from 'vitest';
import {
  answeredLine,
  compactStillOpen,
  followUpCounts,
  moreOpenLine,
  tidyWatchFor,
} from '../../src/shared/cardWords';
import type { FollowUpLine } from '../../src/shared/views/card';

describe('what to watch for', () => {
  it('says a follow-up that is not done as a line of its own, not a second chained sentence', () => {
    expect(
      tidyWatchFor(
        'A crashed Varnish child was not treated as critical until WMR-22. Why ATS-tls kept restarted frontends marked down, WMR-14, is not done.',
      ),
    ).toBe(
      'A crashed Varnish child was not treated as critical until WMR-22. Still open: WMR-14, why ATS-tls kept restarted frontends marked down.',
    );
  });

  it('reads the key first too, and closes a colon as a sentence', () => {
    expect(
      tidyWatchFor(
        'A VCL change can pass review and still break one cluster. WMR-6, testing VCL changes against every cluster in CI, is not done.',
      ),
    ).toBe(
      'A VCL change can pass review and still break one cluster. Still open: WMR-6, testing VCL changes against every cluster in CI.',
    );
    expect(
      tidyWatchFor(
        'Nothing showed Gerrit’s insides: T184086, a Prometheus exporter for Gerrit, is not done.',
      ),
    ).toBe(
      'Nothing showed Gerrit’s insides. Still open: T184086, a Prometheus exporter for Gerrit.',
    );
  });

  it('keeps words that name no unfinished follow-up as they are', () => {
    const plainWords = 'Port saturation paged nobody: T224888 is to make it page.';
    expect(tidyWatchFor(plainWords)).toBe(plainWords);
    expect(tidyWatchFor('Keep the retry guard.')).toBe('Keep the retry guard.');
  });
});

const line = (key: string, runInto: number, waiting: number, ageDays: number): FollowUpLine =>
  ({
    id: key,
    key,
    title: key,
    runInto,
    waiting,
    ageDays,
    done: false,
    declined: false,
  }) as FollowUpLine;

describe('the follow-ups still open, on the panel', () => {
  it('says the work waiting only when there is some', () => {
    expect(followUpCounts({ runInto: 10, waiting: 0 })).toBe('Hit 10 times in 30 days');
    expect(followUpCounts({ runInto: 1, waiting: 2 })).toBe(
      'Hit 1 time in 30 days · 2 tasks waiting',
    );
  });

  it('names the follow-up that matters most and counts the rest', () => {
    const lines = [
      line('WMR-14', 10, 0, 30),
      line('WMR-11', 10, 1, 341),
      line('WMR-10', 10, 0, 700),
    ];
    const { top, more } = compactStillOpen(lines);
    expect(top?.key).toBe('WMR-11');
    expect(more).toBe(2);
    expect(moreOpenLine(more)).toBe('and 2 more, on the full card');
    expect(compactStillOpen([])).toEqual({ top: undefined, more: 0 });
  });
});

describe('the panel once every card is answered', () => {
  it('says the answers and that nothing more is asked', () => {
    const answer = (kind: 'not_affected' | 'plan_changed') =>
      ({ currentAnswer: { kind } }) as Parameters<typeof answeredLine>[0][number];
    expect(answeredLine([answer('not_affected'), answer('not_affected')])).toBe(
      'Answered: Not affected. Nothing more is asked of this work here.',
    );
    expect(answeredLine([answer('not_affected'), answer('plan_changed')])).toBe(
      'Answered: Not affected, Plan changed. Nothing more is asked of this work here.',
    );
  });
});
