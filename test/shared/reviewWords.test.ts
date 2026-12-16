/** After the owner approves, the page says what "open" now means. */
import { describe, expect, it } from 'vitest';
import { APPROVE, savedLine } from '../../src/shared/reviewWords';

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
