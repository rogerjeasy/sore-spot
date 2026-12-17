/**
 * The board's empty state on a site's own records, when nothing has hit any follow-up yet: it
 * says the next step from the same records as Start here, never a step already done.
 */
import { describe, expect, it } from 'vitest';
import { nothingHitNext } from '../../src/shared/nothingHit';

describe('what the board says when nothing has hit yet', () => {
  it('asks to pair a code host when none is paired', () => {
    const next = nothingHitNext({ paired: false, backfillRan: false, proposals: 0 });
    expect(next.action).toBe('pair');
    expect(next.button).toBe('Pair GitHub or Bitbucket');
    expect(next.line).toContain('Pair GitHub or Bitbucket in Settings');
  });

  it('once paired, never offers pairing again: backfill is what is next', () => {
    const next = nothingHitNext({ paired: true, backfillRan: false, proposals: 0 });
    expect(next.action).toBe('none');
    expect(next.button).toBeUndefined();
    expect(next.line).not.toMatch(/Pair GitHub/);
    expect(next.line).toContain('Run backfill once on GitHub (Actions → Sore Spot backfill)');
  });

  it('once paired and backfilled, says only where hits come from', () => {
    const next = nothingHitNext({ paired: true, backfillRan: true, proposals: 0 });
    expect(next.action).toBe('none');
    expect(next.line).not.toMatch(/Pair GitHub|backfill/);
    expect(next.line).toContain('pull request or a coding agent');
  });

  it('puts proposals waiting first, paired or not, with the one action that approves them', () => {
    for (const paired of [true, false]) {
      const next = nothingHitNext({ paired, backfillRan: false, proposals: 4 });
      expect(next.action).toBe('proposals');
      expect(next.button).toBe('4 proposals wait for you: review them');
      expect(next.line).not.toMatch(/Pair GitHub/);
    }
  });

  it('says it the same way on an older reading that does not know the pairing', () => {
    expect(nothingHitNext({ proposals: 0 }).action).toBe('pair');
  });
});
