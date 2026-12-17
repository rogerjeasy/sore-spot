/**
 * Done in Jira is not healed. A sore spot whose follow-ups closed before Sore Spot was
 * installed, or that ended on Done with no deployment, says so on the Healed tab, and is never
 * held to the target or asked whether it held.
 */
import { describe, expect, it } from 'vitest';
import { ENDED, endedHow } from '../../src/shared/historyWords';

const INSTALLED = '2026-12-06T00:00:00.000Z';
const healed = (followUps: unknown[], cause = 'lifecycle') => ({
  state: 'healed',
  cause,
  evidence: { followUps },
});

describe('endedHow', () => {
  it('a follow-up deployed to production heals', () => {
    const t = healed([{ counts: true, verdict: 'deployed', doneAt: '2026-12-10T00:00:00Z' }]);
    expect(endedHow(t, INSTALLED)).toBe('deployed');
  });
  it('follow-ups done before install: closed before Sore Spot was installed', () => {
    const t = healed(
      [
        { counts: true, verdict: 'done_no_code', doneAt: '2026-03-15T00:00:00Z' },
        { counts: true, verdict: 'history', doneAt: '2026-03-15T00:00:00Z' },
      ],
      'scan',
    );
    expect(endedHow(t, INSTALLED)).toBe('beforeInstall');
  });
  it('Done after install with no deployment says so', () => {
    const t = healed([{ counts: true, verdict: 'done_no_code', doneAt: '2026-12-10T00:00:00Z' }]);
    expect(endedHow(t, INSTALLED)).toBe('doneNoDeployment');
  });
  it('a scan that found nothing to check is before install', () => {
    expect(endedHow(healed([], 'scan'), INSTALLED)).toBe('beforeInstall');
  });
  it('a retirement is not a healing', () => {
    expect(endedHow({ state: 'retired', evidence: {} }, INSTALLED)).toBeUndefined();
  });
  it('has words for each, without "healed"', () => {
    expect(ENDED.beforeInstall).toBe('Closed before Sore Spot was installed');
    expect(ENDED.doneNoDeployment).not.toMatch(/healed/i);
  });
});
