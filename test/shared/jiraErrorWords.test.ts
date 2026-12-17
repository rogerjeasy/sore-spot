/** Jira's refusals, said in plain words on "Needs a look": never raw JSON. */
import { describe, expect, it } from 'vitest';
import { EMAIL_OFF, isEmailOff, plainJiraError, triesLine } from '../../src/shared/jiraErrorWords';

const EMAIL =
  'Jira POST failed with 403: {"errorMessages":["Outgoing emails disabled."],"errors":{}}';

describe('plainJiraError', () => {
  it('says outgoing email is off, in plain words', () => {
    expect(plainJiraError(EMAIL)).toBe(EMAIL_OFF.short);
    expect(isEmailOff(EMAIL)).toBe(true);
    expect(isEmailOff('Jira POST failed with 403: {"errorMessages":["Forbidden"]}')).toBe(false);
  });
  it.each([
    [
      'Jira PUT failed with 403: {"errorMessages":["No"]}',
      'Jira refused: Sore Spot may not do this on this work item. Jira said: “No”',
    ],
    [
      'Jira POST failed with 404: {"errorMessages":[]}',
      'The work item is gone, or Sore Spot cannot see it.',
    ],
    ['Jira POST failed with 429: {}', 'Jira was busy and asked Sore Spot to wait.'],
    ['Jira POST failed with 503: <html>down</html>', 'Jira did not answer.'],
    [
      'Jira POST failed with 400: {"errors":{"field":"is required"}}',
      'Jira refused the change. Jira said: “field: is required”',
    ],
  ])('%s', (raw, said) => {
    expect(plainJiraError(raw)).toBe(said);
  });
  it('never shows JSON, even for an error it does not know', () => {
    const said = plainJiraError('Jira POST failed with 400: {"weird":{"a":1}}');
    expect(said).toBe('Jira refused the change.');
    expect(plainJiraError('socket hang up')).toBe('Sore Spot could not reach Jira.');
    expect(plainJiraError(undefined)).toBe('');
  });
});

describe('triesLine', () => {
  it('says the real count, whatever it is', () => {
    expect(triesLine(1, false)).toBe('Tried once');
    expect(triesLine(3, false)).toBe('Tried 3 times');
    expect(triesLine(13, true)).toBe('Tried 13 times, then stopped');
  });
});
