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

  it('leaves a post-incident review out: it is the review, not a follow-up', () => {
    for (const title of [
      'Post Incident Review for Major Incident',
      'Post-incident review: checkout outage',
      'PIR - payments latency',
      'Postmortem review of the 4 February outage',
      'Post-mortem: duplicate bills',
    ])
      expect(isLinkedNoise({ title, issueType: 'Task' }, settings)).toBe(true);
    expect(
      isLinkedNoise({ title: 'Payments latency', issueType: 'Post-incident review' }, settings),
    ).toBe(true);
  });

  it('keeps a follow-up that only mentions a review, or a word that holds the letters', () => {
    for (const title of [
      'Add the retry the post-incident review asked for',
      'Fix the spiral in the pipeline',
      'Raise thread_pool_max for Varnish',
    ])
      expect(isLinkedNoise({ title, issueType: 'Task' }, settings)).toBe(false);
  });
});
