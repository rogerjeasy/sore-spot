import { describe, expect, it } from 'vitest';
import { isLinkedNoise } from '../../src/backend/services/linkedNoise';
import type { EffectiveSettings } from '../../src/shared/settings';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';

const settings = DEFAULT_SETTINGS as unknown as EffectiveSettings;

describe('isLinkedNoise: incidents and alerts linked as work are not follow-ups', () => {
  it('leaves a security alert out', () => {
    const title = 'Active Threat Confirmed: [Sentinel] Suspicious PowerShell execution';
    expect(isLinkedNoise({ title, issueType: 'Task' }, settings)).toBe(true);
  });

  it('leaves an incident out by its work type', () => {
    expect(
      isLinkedNoise({ title: 'Checkout slow', issueType: '[System] Incident' }, settings),
    ).toBe(true);
  });

  it('keeps a Problem and an ordinary task', () => {
    const title = 'Billing system is sending duplicate bills';
    expect(isLinkedNoise({ title, issueType: 'Problem' }, settings)).toBe(false);
    expect(isLinkedNoise({ title: 'Make payment requests safe to repeat' }, settings)).toBe(false);
  });
});
