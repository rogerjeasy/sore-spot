/** The words a new user meets by default: plain, and the same in Jira's field and on screen. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LABEL, PRESSURE_FIELD_NAME } from '../../src/shared/words';

const manifest = readFileSync(new URL('../../manifest.yml', import.meta.url), 'utf8');

describe('plain words by default', () => {
  it('names the count "times hit", in the Jira field and on screen alike', () => {
    expect(PRESSURE_FIELD_NAME.runInto).toBe('Sore Spot: times hit (30 days)');
    expect(manifest).toContain(`name: '${PRESSURE_FIELD_NAME.runInto}'`);
    expect(LABEL.runInto).toBe('Times hit');
  });

  it('offers outside agents no tool that is off by default', () => {
    for (const tool of ['take-hunt-brief', 'report-hunt', 'report-renamed-file'])
      expect(manifest).not.toContain(tool);
  });
});
