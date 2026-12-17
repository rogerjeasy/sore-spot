/** After the owner approves, the page says what "open" now means. */
import { describe, expect, it } from 'vitest';
import { APPROVE, nothingLinkedLine, savedLine, TO_REVIEW } from '../../src/shared/reviewWords';

describe('after approving', () => {
  it('says an approved sore spot is now open, and what that means', () => {
    expect(savedLine('open')).toContain('now open');
    expect(savedLine('open')).toContain('warned');
    expect(savedLine('healed')).toContain('healed');
  });

  it('asks to approve, without promising that a page opens', () => {
    expect(APPROVE.first).toBe('Approve');
  });
});

describe('the chain, where the graph links nothing', () => {
  it('names every empty link in one line, not one line each', () => {
    expect(
      nothingLinkedLine([
        { key: 'WMR-3', role: 'fix' },
        { key: 'WMR-4', role: 'follow_up' },
        { key: 'WMR-5', role: 'follow_up' },
      ]),
    ).toBe('The fix and 2 follow-ups have nothing linked in the graph yet: WMR-3, WMR-4, WMR-5.');
    expect(
      nothingLinkedLine([
        { key: 'A-1', role: 'fix' },
        { key: 'A-2', role: 'fix' },
      ]),
    ).toBe('2 fixes have nothing linked in the graph yet: A-1, A-2.');
    expect(nothingLinkedLine([{ key: 'A-9', role: 'follow_up' }])).toBe(
      '1 follow-up has nothing linked in the graph yet: A-9.',
    );
    expect(nothingLinkedLine([])).toBe('');
  });
});

describe('what waits for review, counted, with one way to it', () => {
  it('says how many wait and that they warn nobody until then', () => {
    expect(TO_REVIEW.line(4)).toBe(
      '4 sore spots wait for their owner’s review. Until then they warn nobody.',
    );
    expect(TO_REVIEW.line(1)).toBe(
      '1 sore spot waits for its owner’s review. Until then it warns nobody.',
    );
    expect(TO_REVIEW.back).toBe('Back to the sore spots to review');
  });
});
