/** A work item that was held keeps saying so once its follow-up ships and lets it go. */
import { describe, expect, it } from 'vitest';
import { wasWaitingOf } from '../../src/core/wasWaiting';
import { wasWaitingLine } from '../../src/shared/healingWords';

const shipped = { workItemId: 'f6', state: 'successful', at: '2026-12-17T08:00:00.000Z' };

describe('was waiting', () => {
  it('names the follow-up it waited on, once that shipped and let it go', () => {
    expect(wasWaitingOf([{ followUpId: 'f6', kind: 'released', ref: 'w1' }], [shipped])).toEqual([
      { followUpId: 'f6', shippedAt: '2026-12-17T08:00:00.000Z' },
    ]);
  });

  it('says nothing while the work still waits, or when the follow-up did not ship', () => {
    expect(wasWaitingOf([{ followUpId: 'f6', kind: 'added', ref: 'a1' }], [shipped])).toEqual([]);
    expect(wasWaitingOf([{ followUpId: 'f6', kind: 'released', ref: 'a2' }], [])).toEqual([]);
    expect(
      wasWaitingOf(
        [{ followUpId: 'f6', kind: 'released', ref: 'w1' }],
        [{ ...shipped, state: 'rolled_back' }],
      ),
    ).toEqual([]);
  });

  it('says nothing when the wait ended because the work item itself ended', () => {
    expect(
      wasWaitingOf([{ followUpId: 'f6', kind: 'released', ref: 'ended:done:27' }], [shipped]),
    ).toEqual([]);
  });

  it('reads as one quiet line', () => {
    expect(wasWaitingLine('WMR-6', '2026-12-17T08:00:00.000Z')).toBe(
      'Was waiting on WMR-6, which shipped on 17 December 2026. Nothing holds this work now.',
    );
  });
});
