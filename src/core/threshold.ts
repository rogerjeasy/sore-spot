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
  /** An agent must hand the work to a person at this many of the most severe levels. */
  handsOffLevels: number;
}

/** The threshold: is an answer asked for at this severity? */
export function isAnswerAsked(level: number, rules: TeamRules): boolean {
  return level < rules.answerLevels;
}

/** The line for agents: how far may an agent go alone at this severity? */
export function agentLineAt(level: number, rules: TeamRules): AgentLine {
  if (level < rules.handsOffLevels) return 'hands_off';
  return level < rules.confirmLevels ? 'confirm' : 'tell';
}

/** Above "tell", an agent cannot settle a sore spot by itself: a person must step in. */
export const agentMustAsk = (line: AgentLine): boolean => line !== 'tell';

export interface AskInput {
  state: SoreSpotState;
  level: number;
  actor: ActorKind;
  rules: TeamRules;
  /**
   * Whether an agent made the change cannot be told (a pull request whose commits could not
   * be read, or a bot not known). It fails closed: where the level is hands off, a person must
   * confirm the answer (a person who may edit the incident clears it in Jira); below it, it is
   * asked as a person's.
   */
  maybeAgent?: boolean;
}

/** What the check asks of whoever is making the change. Only open sore spots ask. */
export function whatIsAsked({ state, level, actor, rules, maybeAgent }: AskInput): Asked {
  if (state !== 'open' || !isAnswerAsked(level, rules)) return 'nothing';
  const line = agentLineAt(level, rules);
  if (actor !== 'agent')
    return maybeAgent && line === 'hands_off' ? 'answer_with_confirmation' : 'answer';
  if (line === 'hands_off') return 'person_only';
  return line === 'confirm' ? 'answer_with_confirmation' : 'answer';
}

export interface AnswerFact {
  actorKind: ActorKind;
  /** The line that applied when the answer was given. */
  neededConfirmation: boolean;
  confirmed: boolean;
}

/**
 * An answer stands unless it needed a confirmation and has none yet, whoever gave it. An
 * agent's needs one at "confirm"; a person's own answer is recorded as needing none, except
 * on a work item where their own agent answered at that severity (services/answers.ts), so it
 * cannot step around the confirmation. At "hands off" an agent's answer is never taken, so it
 * never reaches this question.
 */
export function isAnswerAcceptable(answer: AnswerFact | undefined): boolean {
  if (!answer) return false;
  return !answer.neededConfirmation || answer.confirmed;
}
