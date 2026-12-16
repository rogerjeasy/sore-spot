import { describe, expect, it } from 'vitest';
import type { HealedSubject } from '../../src/core/healed';
import {
  healingsToName,
  inCompletionOrder,
  isRecentHealing,
  RECENT_HEALING_DAYS,
} from '../../src/core/healed';
import type { DeploymentEvidence, FollowUpFact } from '../../src/core/lifecycle';
import { evaluateLifecycle } from '../../src/core/lifecycle';
import { DAY_MS } from '../../src/shared/domain';

const NOW = new Date('2026-12-16T12:00:00.000Z');
const daysAgo = (count: number): string => new Date(NOW.getTime() - count * DAY_MS).toISOString();

const healed = (change: Partial<HealedSubject> = {}): HealedSubject => ({
  id: 's1',
  state: 'healed',
  stateAt: daysAgo(1),
  verdicts: ['deployed'],
  ...change,
});

describe('healingsToName: which healings a check names on the places it touched', () => {
  it('names a sore spot that healed recently', () => {
    expect(healingsToName([healed()], [], NOW)).toEqual(['s1']);
  });

  it('names a healing only while the daily sweep still re-reads it', () => {
    expect(isRecentHealing(healed({ stateAt: daysAgo(RECENT_HEALING_DAYS) }), NOW)).toBe(true);
    expect(
      healingsToName([healed({ stateAt: daysAgo(RECENT_HEALING_DAYS + 1) })], [], NOW),
    ).toEqual([]);
  });

  it('does not trust a healing dated in the future', () => {
    expect(isRecentHealing(healed({ stateAt: daysAgo(-1) }), NOW)).toBe(false);
  });

  it('names only healed sore spots: open, accepted and retired ones are not healings', () => {
    const states = ['open', 'proposed', 'accepted', 'retired'] as const;
    expect(
      healingsToName(
        states.map((state) => healed({ state })),
        [],
        NOW,
      ),
    ).toEqual([]);
  });

  it('drops the note as soon as a rollback is on record, before the sore spot is evaluated again', () => {
    expect(healingsToName([healed({ verdicts: ['deployed', 'rolled_back'] })], [], NOW)).toEqual(
      [],
    );
  });

  it('drops the note when a later incident left a live sore spot on the same places', () => {
    expect(
      healingsToName([healed({ stateAt: daysAgo(10) })], [{ occurredAt: daysAgo(3) }], NOW),
    ).toEqual([]);
    // An older incident still open beside it says nothing about whether this cure held.
    expect(
      healingsToName([healed({ stateAt: daysAgo(10) })], [{ occurredAt: daysAgo(40) }], NOW),
    ).toEqual(['s1']);
  });

  it('names the newest healings first, at most three', () => {
    const many = [5, 1, 9, 3].map((age) => healed({ id: `s${age}`, stateAt: daysAgo(age) }));
    expect(healingsToName(many, [], NOW)).toEqual(['s1', 's3', 's5']);
  });
});

describe('a rollback takes the healed note away', () => {
  const deployed: DeploymentEvidence = {
    kind: 'E3',
    state: 'successful',
    at: daysAgo(2),
    readHow: 'Deployment recorded by hand',
    by: { name: 'Ana Ruiz' },
  };
  const followUp = (evidence: DeploymentEvidence): FollowUpFact => ({
    workItemId: 'w15',
    key: 'FERN-15',
    statusCategory: 'done',
    declined: false,
    doneAt: daysAgo(3),
    codeStatement: 'has_code',
    hasCommits: true,
    evidence,
  });
  const site = { hasCodeHost: true, hasDeploymentInfo: true, installedAt: daysAgo(300) };

  it('reopens the sore spot, and an open sore spot is never named as healed', () => {
    const rolledBack = followUp({ ...deployed, state: 'rolled_back', at: daysAgo(1) });
    const result = evaluateLifecycle({
      current: 'healed',
      approved: true,
      healedWith: ['w15'],
      followUps: [rolledBack],
      site,
    });
    expect(result.state).toBe('open');
    const subject = healed({
      state: result.state,
      verdicts: result.followUps.map((each) => each.verdict),
    });
    expect(healingsToName([subject], [], NOW)).toEqual([]);
  });

  it('keeps the note while the deployment it rests on stands', () => {
    const result = evaluateLifecycle({
      current: 'healed',
      approved: true,
      healedWith: ['w15'],
      followUps: [followUp(deployed)],
      site,
    });
    expect(result.state).toBe('healed');
    const verdicts = result.followUps.map((each) => each.verdict);
    expect(healingsToName([healed({ verdicts })], [], NOW)).toEqual(['s1']);
  });
});

describe('inCompletionOrder: the follow-up whose finish completed the healing comes last', () => {
  it('orders oldest first, and puts a follow-up with no known time first', () => {
    const ordered = inCompletionOrder([
      { key: 'FERN-15', at: daysAgo(1) },
      { key: 'FERN-17', at: daysAgo(5) },
      { key: 'FERN-18' },
      { key: 'FERN-16', at: daysAgo(9) },
    ]);
    expect(ordered.map((followUp) => followUp.key)).toEqual([
      'FERN-18',
      'FERN-16',
      'FERN-17',
      'FERN-15',
    ]);
  });

  it('keeps the given order when times are equal or unreadable', () => {
    const ordered = inCompletionOrder([
      { key: 'A', at: daysAgo(2) },
      { key: 'B', at: daysAgo(2) },
      { key: 'C', at: 'not a date' },
    ]);
    expect(ordered.map((followUp) => followUp.key)).toEqual(['C', 'A', 'B']);
  });
});
