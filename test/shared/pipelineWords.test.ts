/** A pipeline's report (E6) is said as the pipeline's: its name and run, never "by hand". */
import { beforeEach, describe, expect, it } from 'vitest';
import type { FollowUpEvaluation } from '../../src/core/lifecycle';
import { evidenceLine } from '../../src/shared/evidenceWords';
import { showDatesIn } from '../../src/shared/format';
import { shippedWords } from '../../src/shared/healingWords';

const DEPLOYED: Pick<FollowUpEvaluation, 'verdict' | 'evidence' | 'doneAt'> = {
  verdict: 'deployed',
  evidence: {
    kind: 'E6',
    state: 'successful',
    at: '2026-12-16T10:00:00.000Z',
    readHow: 'Reported by GitHub Actions, acme/app workflow Deploy run 42',
  },
};

beforeEach(() => showDatesIn('UTC'));

describe('a deployment reported by a pipeline', () => {
  it('the panel line names the pipeline and the run', () => {
    expect(evidenceLine(DEPLOYED)).toBe(
      'deployed 16 December · reported by GitHub Actions, acme/app workflow Deploy run 42',
    );
  });
  it('the healing says how it shipped, in the pipeline’s words', () => {
    expect(shippedWords('FERN-15', DEPLOYED).how).toBe(
      'deployed to production (reported by GitHub Actions, acme/app workflow Deploy run 42)',
    );
  });
  it('never says "by hand"', () => {
    expect(evidenceLine(DEPLOYED)).not.toMatch(/by hand/);
    expect(shippedWords('FERN-15', DEPLOYED).how).not.toMatch(/by hand/);
  });
});
