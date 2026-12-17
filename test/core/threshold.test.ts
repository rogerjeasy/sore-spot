import { describe, expect, it } from 'vitest';
import type { TeamRules } from '../../src/core/threshold';
import {
  agentLineAt,
  agentMustAsk,
  isAnswerAcceptable,
  isAnswerAsked,
  whatIsAsked,
} from '../../src/core/threshold';

// Answers asked at the two most severe levels; confirmation at the top two; hands off at the top.
const rules: TeamRules = { answerLevels: 2, confirmLevels: 2, handsOffLevels: 1 };

describe('isAnswerAsked: the threshold is a lookup', () => {
  it.each([
    [0, true],
    [1, true],
    [2, false],
    [5, false],
  ])('level %i: %s', (level, asked) => {
    expect(isAnswerAsked(level, rules)).toBe(asked);
  });
});

describe('agentLineAt', () => {
  it.each([
    [0, 'hands_off'],
    [1, 'confirm'],
    [2, 'tell'],
    [9, 'tell'],
  ] as const)('level %i: %s', (level, line) => {
    expect(agentLineAt(level, rules)).toBe(line);
  });
  it.each([
    ['tell', false],
    ['confirm', true],
    ['hands_off', true],
  ] as const)('an agent at %s must ask a person: %s', (line, must) => {
    expect(agentMustAsk(line)).toBe(must);
  });
});

describe('whatIsAsked: only open sore spots ask', () => {
  it.each([
    ['open', 0, 'person', 'answer'],
    ['open', 0, 'agent', 'person_only'],
    ['open', 1, 'agent', 'answer_with_confirmation'],
    ['open', 1, 'person', 'answer'],
    ['open', 3, 'agent', 'nothing'],
    ['open', 3, 'person', 'nothing'],
    ['proposed', 0, 'agent', 'nothing'],
    ['healed', 0, 'person', 'nothing'],
    ['accepted', 0, 'agent', 'nothing'],
    ['retired', 0, 'agent', 'nothing'],
  ] as const)('%s at level %i, by %s: %s', (state, level, actor, asked) => {
    expect(whatIsAsked({ state, level, actor, rules })).toBe(asked);
  });

  it('an agent answer is plain "answer" when the line is only "tell"', () => {
    const loose: TeamRules = { answerLevels: 3, confirmLevels: 0, handsOffLevels: 0 };
    expect(whatIsAsked({ state: 'open', level: 0, actor: 'agent', rules: loose })).toBe('answer');
  });
});

describe('isAnswerAcceptable', () => {
  it.each([
    ['no answer', undefined, false],
    [
      'a person, as recorded: needing no confirmation',
      { actorKind: 'person', neededConfirmation: false, confirmed: false },
      true,
    ],
    [
      'a person behind their own agent, awaiting confirmation',
      { actorKind: 'person', neededConfirmation: true, confirmed: false },
      false,
    ],
    [
      'a person behind their own agent, confirmed by someone else',
      { actorKind: 'person', neededConfirmation: true, confirmed: true },
      true,
    ],
    [
      'an agent with no confirmation needed',
      { actorKind: 'agent', neededConfirmation: false, confirmed: false },
      true,
    ],
    [
      'an agent awaiting confirmation',
      { actorKind: 'agent', neededConfirmation: true, confirmed: false },
      false,
    ],
    [
      'an agent, confirmed by a person',
      { actorKind: 'agent', neededConfirmation: true, confirmed: true },
      true,
    ],
  ] as const)('%s: %s', (_label, answer, ok) => {
    expect(isAnswerAcceptable(answer)).toBe(ok);
  });
});

describe('whatIsAsked: a change that may be an agent’s', () => {
  it('at hands off, a person who may edit the incident clears it in Jira: a confirmation', () => {
    expect(whatIsAsked({ state: 'open', level: 0, actor: 'person', rules, maybeAgent: true })).toBe(
      'answer_with_confirmation',
    );
  });
  it('an agent’s own change at hands off is still hands off', () => {
    expect(whatIsAsked({ state: 'open', level: 0, actor: 'agent', rules })).toBe('person_only');
  });
  it('is asked as a person’s below hands off', () => {
    expect(whatIsAsked({ state: 'open', level: 1, actor: 'person', rules, maybeAgent: true })).toBe(
      'answer',
    );
  });
});
