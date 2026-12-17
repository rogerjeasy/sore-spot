import { describe, expect, it } from 'vitest';
import { cardFormFor, defaultAudience, isInAudience } from '../../src/core/audience';
import {
  isNoisy,
  isStaleWaiting,
  NOISY_MINIMUM,
  staleFiles,
  waitedDays,
} from '../../src/core/attention';
import { productionVerdict } from '../../src/core/chain';
import { debtByWeek, trimLeadingEmpty } from '../../src/core/debt';
import { decideOutcome, selectCards } from '../../src/core/outcome';
import type { RecordRules } from '../../src/core/records';
import { isDeclined, isIncident, proposeRoleOf } from '../../src/core/records';
import type { SeverityFact } from '../../src/core/severity';
import { priorityLevel, severityLevel, severitySortKey } from '../../src/core/severity';
import { daysBetween, targetStatus, targetWeeksAt } from '../../src/core/target';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-08T00:00:00.000Z');
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

describe('audience: fails closed', () => {
  it.each([
    ['shared', 'open', 'unknown', 'full'],
    ['limited', 'open', 'can_read', 'full'],
    ['limited', 'open', 'cannot_read', 'restricted'],
    ['limited', 'open', 'unknown', 'restricted'],
    ['shared', 'proposed', 'unknown', 'note'],
    ['limited', 'proposed', 'cannot_read', 'restricted'],
  ] as const)('%s, %s, access %s: %s', (audience, state, access, form) => {
    expect(cardFormFor({ audience, state, access })).toBe(form);
  });
  it('a security level makes the default limited', () => {
    expect([defaultAudience(true), defaultAudience(false)]).toEqual(['limited', 'shared']);
    expect(isInAudience('limited', 'unknown')).toBe(false);
  });
});

describe('attention: noisy places, stale files, stale waiting', () => {
  it.each([
    [NOISY_MINIMUM, Array(NOISY_MINIMUM).fill('not_affected'), true],
    [NOISY_MINIMUM - 1, Array(NOISY_MINIMUM - 1).fill('not_affected'), false],
    [NOISY_MINIMUM, [...Array(NOISY_MINIMUM - 1).fill('not_affected'), 'waiting'], false],
    [NOISY_MINIMUM + 1, Array(NOISY_MINIMUM).fill('not_affected'), false],
  ])('%i touches with these answers: noisy %s', (touches, answers, noisy) => {
    expect(isNoisy(touches, answers)).toBe(noisy);
  });
  it('lists files no change has met for 90 days, counting from when they were added', () => {
    const files = [
      { entryId: 'a', path: 'a', addedAt: ago(200) },
      { entryId: 'b', path: 'b', addedAt: ago(200), lastTouchAt: ago(10) },
      { entryId: 'c', path: 'c', addedAt: ago(10) },
      { entryId: 'd', path: 'd', addedAt: ago(300), lastTouchAt: ago(91) },
    ];
    expect(staleFiles(files, NOW).map((file) => file.entryId)).toEqual(['a', 'd']);
  });
  it.each([
    [ago(30), 30, false],
    [ago(31), 31, true],
    [new Date(NOW + DAY).toISOString(), 0, false],
  ])('waiting since %s: %i days, stale %s', (since, days, stale) => {
    expect(waitedDays(since, NOW)).toBe(days);
    expect(isStaleWaiting(since, NOW)).toBe(stale);
  });
});

describe('productionVerdict: the newest settled production deployment', () => {
  const deployment = (state: string, at: string, environmentType = 'production') => ({
    name: 'd',
    state,
    environment: 'prod',
    environmentType,
    at,
  });
  it.each([
    ['none', [], undefined],
    ['only staging', [deployment('successful', ago(1), 'staging')], undefined],
    ['a failed one says nothing', [deployment('failed', ago(1))], undefined],
    ['successful', [deployment('successful', ago(2))], 'successful'],
    [
      'rolled back after it succeeded',
      [deployment('successful', ago(2)), deployment('rolled_back', ago(1))],
      'rolled_back',
    ],
    [
      'deployed again after a rollback',
      [
        deployment('rolled_back', ago(2)),
        deployment('successful', ago(1)),
        deployment('failed', ago(0)),
      ],
      'successful',
    ],
  ])('%s', (_label, deployments, state) => {
    expect(productionVerdict(deployments)?.state).toBe(state);
  });
});

describe('debtByWeek', () => {
  const now = new Date(NOW);
  it('counts open and healed per week', () => {
    const weeks = debtByWeek(
      [{ occurredAt: ago(20) }, { occurredAt: ago(20), endedAt: ago(3) }],
      now,
      4,
    );
    expect(weeks.map((week) => [week.open, week.healed])).toEqual([
      [0, 0],
      [2, 0],
      [2, 0],
      [1, 1],
    ]);
  });
  it('starts the chart a week before the records start', () => {
    const weeks = debtByWeek([{ occurredAt: ago(10) }], now, 6);
    expect(trimLeadingEmpty(weeks)).toHaveLength(3);
    expect(trimLeadingEmpty(debtByWeek([], now, 3))).toEqual([]);
  });
});

describe('decideOutcome: the result for the change as a whole', () => {
  const card = (
    state: 'open' | 'healed' | 'proposed',
    asked: 'nothing' | 'answer' | 'person_only',
    answered = false,
    waiting = false,
    cure = false,
  ) => ({ state, asked, answered, waiting, cure });
  it.each([
    ['nothing matched', [], 'nothing'],
    ['only healed sore spots', [card('healed', 'answer')], 'nothing'],
    ['a note', [card('proposed', 'nothing')], 'note'],
    ['an answer is asked', [card('open', 'answer')], 'answer_needed'],
    ['answered', [card('open', 'answer', true)], 'note'],
    ['answered "waiting"', [card('open', 'answer', true, true)], 'waiting'],
    ['the cure', [card('open', 'nothing', false, false, true)], 'cure'],
    [
      'hands off outranks the cure',
      [card('open', 'nothing', false, false, true), card('open', 'person_only')],
      'hands_off',
    ],
    ['hands off on a healed one is silent', [card('healed', 'person_only')], 'nothing'],
  ] as const)('%s', (_label, cards, outcome) => {
    expect(decideOutcome(cards)).toBe(outcome);
  });
  it('shows at most three cards, most severe then newest', () => {
    const items = [
      { id: 'a', severityKey: 2, occurredAt: '2026-01-01' },
      { id: 'b', severityKey: -1, occurredAt: '2026-01-01' },
      { id: 'c', severityKey: 2, occurredAt: '2026-05-01' },
      { id: 'd', severityKey: 3, occurredAt: '2026-01-01' },
      { id: 'e', severityKey: 0, occurredAt: '2026-01-01' },
    ];
    const { shown, more } = selectCards(items);
    expect(shown.map((item) => item.id)).toEqual(['b', 'e', 'c']);
    expect(more).toBe(2);
  });
});

describe('records: how incidents and follow-ups are recognised', () => {
  const rules: RecordRules = {
    incidentTypes: ['Incident'],
    incidentLabels: ['postmortem'],
    followUpMarking: { labels: ['follow-up'], linkTypes: ['is caused by'], workTypes: ['Problem'] },
    fixMarking: { labels: ['incident-fix'], linkTypes: [] },
    declinedNames: ["Won't do", 'Declined'],
  };
  const record = (change: object = {}) => ({
    labels: [],
    statusName: 'To Do',
    statusCategory: 'todo' as const,
    ...change,
  });
  it.each([
    ['by type, any case', record({ issueType: 'incident' }), true],
    ['by label', record({ labels: ['PostMortem'] }), true],
    ['neither', record({ issueType: 'Task' }), false],
  ])('incident %s: %s', (_label, fact, incident) => {
    expect(isIncident(fact, rules)).toBe(incident);
  });
  it.each([
    ['done as "Won\'t do"', record({ statusCategory: 'done', resolution: "won't do" }), true],
    ['a status named Declined', record({ statusCategory: 'done', statusName: 'Declined' }), true],
    ['done', record({ statusCategory: 'done', resolution: 'Done' }), false],
    ['not done yet', record({ resolution: "Won't do" }), false],
  ])('declined when %s: %s', (_label, fact, declined) => {
    expect(isDeclined(fact, rules.declinedNames)).toBe(declined);
  });
  it.each([
    [
      'another incident',
      record({ issueType: 'Incident', labels: ['follow-up'] }),
      'relates to',
      'other',
    ],
    ['the fix', record({ labels: ['incident-fix'] }), 'relates to', 'fix'],
    ['a follow-up by label', record({ labels: ['follow-up'] }), 'relates to', 'follow_up'],
    ['a follow-up by link type', record(), 'is caused by', 'follow_up'],
    [
      'a follow-up by work type (a JSM Problem)',
      record({ issueType: 'Problem' }),
      'relates to',
      'follow_up',
    ],
    ['unmarked open work: possible', record(), 'relates to', 'possible'],
    ['unmarked done work: other', record({ statusCategory: 'done' }), 'relates to', 'other'],
  ] as const)('%s', (_label, fact, linkType, role) => {
    expect(proposeRoleOf(fact, linkType, rules)).toBe(role);
  });
});

describe('severity and target', () => {
  const order = ['Highest', 'High', 'Medium', 'Low'];
  it.each<[SeverityFact, number, number, number]>([
    [{ priorityName: 'high', isMajor: false }, 1, 1, 1],
    [{ priorityName: 'Unknown', isMajor: false }, 4, 4, 4],
    [{ isMajor: false }, 4, 4, 4],
    [{ priorityName: 'Low', isMajor: true }, 0, -1, 3],
  ])('%j: level %i, sort key %i, priority %i', (fact, level, key, priority) => {
    expect(severityLevel(fact, order)).toBe(level);
    expect(severitySortKey(fact, order)).toBe(key);
    expect(priorityLevel(fact.priorityName, order)).toBe(priority);
  });
  const targetRules = { answerLevels: 2, targetWeeks: { severe: 4, other: 8 } };
  it.each([
    [0, 4],
    [1, 4],
    [2, 8],
  ])('level %i gets %i weeks', (level, weeks) => {
    expect(targetWeeksAt(level, targetRules)).toBe(weeks);
  });
  it.each([
    [0, 4, { weeks: 4, week: 1, past: false, overDays: 0 }],
    [28, 4, { weeks: 4, week: 5, past: false, overDays: 0 }],
    [29, 4, { weeks: 4, week: 5, past: true, overDays: 1 }],
    [174, 4, { weeks: 4, week: 25, past: true, overDays: 146 }],
    [-3, 4, { weeks: 4, week: 1, past: false, overDays: 0 }],
  ])('%i days against %i weeks', (age, weeks, status) => {
    expect(targetStatus(age, weeks)).toEqual(status);
  });
  it('days between two moments, never negative', () => {
    expect(daysBetween(ago(10), ago(0))).toBe(10);
    expect(daysBetween(ago(0), ago(10))).toBe(0);
  });
});
