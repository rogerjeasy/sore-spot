import { describe, expect, it } from 'vitest';
import { pressureJql, pressureSearchUrl } from '../../src/shared/backlogSearch';

describe("Jira's own search, sorted by what follow-ups cost", () => {
  it('sorts by work waiting, then by times run into', () => {
    expect(pressureJql({ runInto: 'customfield_10050', workWaiting: 'customfield_10051' })).toBe(
      'cf[10050] is not EMPTY ORDER BY cf[10051] DESC, cf[10050] DESC',
    );
  });

  it('keeps to the projects of the follow-ups the board ranks, the sample’s apart', () => {
    const fields = { runInto: 'customfield_10050', workWaiting: 'customfield_10051' };
    expect(pressureJql(fields, ['OPS', 'PAY', 'OPS'])).toBe(
      'project in (OPS, PAY) AND cf[10050] is not EMPTY ORDER BY cf[10051] DESC, cf[10050] DESC',
    );
    expect(pressureJql(fields, ['bad key"'])).toBe(
      'cf[10050] is not EMPTY ORDER BY cf[10051] DESC, cf[10050] DESC',
    );
  });

  it('offers nothing until both fields are known', () => {
    expect(pressureJql({ runInto: 'customfield_10050' })).toBeUndefined();
    expect(
      pressureSearchUrl({ runInto: 'nonsense', workWaiting: 'customfield_1' }),
    ).toBeUndefined();
  });

  it('is an address inside Jira', () => {
    const url = pressureSearchUrl({ runInto: 'customfield_1', workWaiting: 'customfield_2' });
    expect(url?.startsWith('/issues/?jql=')).toBe(true);
    expect(decodeURIComponent(url?.slice('/issues/?jql='.length) ?? '')).toContain('cf[1]');
  });
});
