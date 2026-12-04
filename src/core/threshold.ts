/**
 * The threshold and the line for agents (architecture, sections 8.4 and 8.5).
 * Both are lookups in a table the team owns. Neither has an exception path.
 */
import type { ActorKind, AgentLine, Asked, SoreSpotState } from '../shared/domain';

export interface TeamRules {
  /** An answer is asked for at this many of the most severe levels. */
  answerLevels: number;
  /** A person must confirm an agent's answer at this many of the most severe levels. */
  confirmLevels: number;
}

/** The threshold: is an answer asked for at this severity? */
export function isAnswerAsked(level: number, rules: TeamRules): boolean {
  return level < rules.answerLevels;
}

/** The line for agents: how far may an agent go alone at this severity? */
export function agentLineAt(level: number, rules: TeamRules): AgentLine {
  return level < rules.confirmLevels ? 'confirm' : 'tell';
}

export interface AskInput {
  state: SoreSpotState;
  level: number;
  actor: ActorKind;
  rules: TeamRules;
}

/** What the check asks of whoever is making the change. Only open sore spots ask. */
export function whatIsAsked({ state, level, actor, rules }: AskInput): Asked {
  if (state !== 'open' || !isAnswerAsked(level, rules)) return 'nothing';
  if (actor === 'agent' && agentLineAt(level, rules) === 'confirm') {
    return 'answer_with_confirmation';
  }
  return 'answer';
}

export interface AnswerFact {
  actorKind: ActorKind;
  /** The line that applied when the answer was given. */
  neededConfirmation: boolean;
  confirmed: boolean;
}

/** A person's answer always stands. An agent's stands once the line for agents is met. */
export function isAnswerAcceptable(answer: AnswerFact | undefined): boolean {
  if (!answer) return false;
  if (answer.actorKind === 'person') return true;
  return !answer.neededConfirmation || answer.confirmed;
}
