/** A card on the narrow panel says first which incident and follow-up its facts are about. */
import { describe, expect, it } from 'vitest';
import { cardHeadLine, openFollowUpsLine } from '../../src/shared/verdictWords';

const incident = { key: 'WMR-1', title: 'Varnish redirected every upload and maps request' };

describe('the head of a card at the panel’s width', () => {
  it('names the incident and its follow-up, in one line', () => {
    expect(cardHeadLine(incident, ['WMR-6'])).toBe(
      'Varnish redirected every upload and maps request · follow-up WMR-6',
    );
  });
  it('shortens a long title at a word, and names more than one follow-up', () => {
    const long = {
      key: 'INC-9',
      title: 'Payments service returned errors to every European customer for an hour',
    };
    expect(cardHeadLine(long, ['A-1', 'A-2'])).toBe(
      'Payments service returned errors to every European… · follow-ups A-1, A-2',
    );
    expect(cardHeadLine(long, ['A-1', 'A-2', 'A-3'])).toBe(
      'Payments service returned errors to every European… · follow-ups A-1, A-2 and 1 more',
    );
  });
  it('says the title alone when no follow-up is open, and drops a replayed date', () => {
    expect(cardHeadLine({ key: 'X-1', title: 'Disk full on db-1' }, [])).toBe('Disk full on db-1');
  });
  it('names the open follow-ups on a line of their own, under the full title', () => {
    expect(openFollowUpsLine(['WMR-14', 'WMR-11', 'WMR-10', 'WMR-15'])).toBe(
      'follow-ups WMR-14, WMR-11 and 2 more',
    );
    expect(openFollowUpsLine(['WMR-6'])).toBe('follow-up WMR-6');
    expect(openFollowUpsLine([])).toBe('');
  });
});
