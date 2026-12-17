/**
 * Once this work item's follow-up has shipped, the sore spots still on its files belong to
 * other incidents. The panel puts them under a calm heading, not as a red card beside "healed".
 */
import { describe, expect, it } from 'vitest';
import { afterShipping, OTHER_INCIDENTS } from '../../src/shared/healingWords';

const card = { soreSpotId: 'other' };

describe('the panel of a follow-up that shipped', () => {
  it('puts the other incidents’ sore spots under a calm heading', () => {
    const said = afterShipping({ pressure: { done: true }, check: { cards: [card] } });
    expect(said).toEqual({ heading: OTHER_INCIDENTS.heading, calm: true });
    expect(OTHER_INCIDENTS.heading).toBe('Still open on these files, from other incidents');
  });

  it('keeps the usual tone while it has not shipped, or is not a follow-up', () => {
    expect(afterShipping({ pressure: { done: false }, check: { cards: [card] } })).toEqual({
      calm: false,
    });
    expect(afterShipping({ check: { cards: [card] } })).toEqual({ calm: false });
  });

  it('says nothing when no other sore spot is on its files', () => {
    expect(afterShipping({ pressure: { done: true }, check: { cards: [] } })).toEqual({
      calm: false,
    });
  });
});
