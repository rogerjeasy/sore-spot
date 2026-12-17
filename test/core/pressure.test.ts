import { describe, expect, it } from 'vitest';
import type { CurrentAnswerFact, TouchFact } from '../../src/core/pressure';
import { ageInDays, countPressure, windowStart } from '../../src/core/pressure';

const NOW = new Date('2026-12-08T12:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

const touch = (change: Partial<TouchFact>): TouchFact => ({
  soreSpotId: 's1',
  changeKey: 'c1',
  actorKind: 'person',
  actorHash: 'p1',
  at: daysAgo(1),
  ...change,
});
const answer = (change: Partial<CurrentAnswerFact>): CurrentAnswerFact => ({
  soreSpotId: 's1',
  changeKey: 'c1',
  kind: 'plan_changed',
  at: daysAgo(1),
  ...change,
});

const count = (touches: TouchFact[], answers: CurrentAnswerFact[] = [], workWaiting = 0) =>
  countPressure({ soreSpotIds: ['s1', 's2'], touches, answers, workWaiting, now: NOW });

describe('countPressure: every number is a count of rows', () => {
  it('counts nothing when nothing happened', () => {
    expect(count([])).toEqual({
      runInto: 0,
      fromHistory: 0,
      byPeople: 0,
      byAgents: 0,
      plansChanged: 0,
      workWaiting: 0,
      incidents: 2,
    });
  });
  it("a change touching two of the follow-up's sore spots counts once", () => {
    expect(count([touch({}), touch({ soreSpotId: 's2' })]).runInto).toBe(1);
  });
  it('counts distinct changes', () => {
    expect(count([touch({}), touch({ changeKey: 'c2' })]).runInto).toBe(2);
  });
  it('leaves out touches older than 30 days', () => {
    expect(
      count([touch({ at: daysAgo(31) }), touch({ changeKey: 'c2', at: daysAgo(29) })]).runInto,
    ).toBe(1);
  });
  it('leaves out touches of other sore spots', () => {
    expect(count([touch({ soreSpotId: 'other' })]).runInto).toBe(0);
  });
  it('counts distinct people and agents apart', () => {
    const result = count([
      touch({ actorHash: 'p1' }),
      touch({ changeKey: 'c2', actorHash: 'p1' }),
      touch({ changeKey: 'c3', actorHash: 'p2' }),
      touch({ changeKey: 'c4', actorKind: 'agent', actorHash: 'a1' }),
    ]);
    expect([result.byPeople, result.byAgents]).toEqual([2, 1]);
  });
  it('counts changed plans by change, in the window, of this follow-up only', () => {
    const result = count(
      [],
      [
        answer({}),
        answer({ soreSpotId: 's2' }),
        answer({ changeKey: 'c2', kind: 'not_affected' }),
        answer({ changeKey: 'c3', at: daysAgo(40) }),
        answer({ changeKey: 'c4', soreSpotId: 'other' }),
      ],
    );
    expect(result.plansChanged).toBe(1);
  });
  it('says how many of the hits were past commits read from history', () => {
    const result = count([
      touch({ changeKey: 'commit:a', surface: 'history' }),
      touch({ changeKey: 'commit:a', soreSpotId: 's2', surface: 'history' }),
      touch({ changeKey: 'commit:b', surface: 'history', at: daysAgo(31) }),
      touch({ changeKey: 'wi:1', surface: 'pull_request' }),
    ]);
    expect([result.runInto, result.fromHistory]).toEqual([2, 1]);
  });
  it('passes waiting work through: it is not limited to the window', () => {
    expect(count([], [], 4).workWaiting).toBe(4);
  });
});

describe('windowStart and ageInDays', () => {
  it('the window starts 30 days back', () => {
    expect(windowStart(NOW).toISOString()).toBe(daysAgo(30));
  });
  it.each([
    [daysAgo(0), 0],
    [daysAgo(1.5), 1],
    [daysAgo(100), 100],
    [new Date(NOW.getTime() + 86_400_000).toISOString(), 0],
  ])('created %s is %i days old', (createdAt, age) => {
    expect(ageInDays(createdAt, NOW)).toBe(age);
  });
});
