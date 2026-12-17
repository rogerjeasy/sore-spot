/** A check result, as the pull request check shows it: one line for the merge, a card each. */
import { cardStoryLines } from '../agentText';
import { formatDate, plural } from '../format';
import type { CardView, CheckResult } from '../views/card';
import { awaitingConfirmation } from '../verdictWords';
import { EMPTY } from '../words';
import type { BridgeCard, BridgeCheckReply } from './protocol';

const PASSING = new Set<CheckResult['outcome']>(['nothing', 'note', 'cure']);

const keysOf = (items: ReadonlyArray<{ key: string }> | undefined): string =>
  (items ?? []).map((item) => item.key).join(', ');

const NEEDS_WORK_ITEM =
  'Sore Spot: name the Jira work item in the pull request title or branch, so the answer can be recorded.';

function summaryOf(result: CheckResult): string {
  switch (result.outcome) {
    case 'nothing':
      return `Sore Spot: ${EMPTY.check}`;
    case 'note':
      return 'Sore Spot: go ahead. Nothing more is asked of this change.';
    case 'cure':
      return `Sore Spot: this is ${keysOf(result.cureFor)}, the follow-up that heals the sore spot. Nothing more is asked of it.`;
    case 'waiting':
      return `Sore Spot: this change waits for ${result.waitingFor?.key ?? 'a follow-up'}. It can merge once that ships, or its answer changes.`;
    case 'hands_off':
      return 'Sore Spot: only a person may change this code.';
    default:
      if (result.rehearsal) return NEEDS_WORK_ITEM;
      if (awaitingConfirmation(result))
        return `Sore Spot: waiting for a person to confirm the answers on ${result.workItem?.key ?? 'the work item'} in Jira.`;
      return `Sore Spot: this change touches ${plural(result.cards.length, 'sore spot')} and an answer is needed. Answer on the Sore Spot card of this pull request.`;
  }
}

/** Where the reply is shown: a public repository's pull request is read by anyone. */
export interface ReplyWhere {
  publicRepository?: boolean;
}

function toBridgeCard(
  card: CardView,
  canAnswer: boolean,
  cure: boolean,
  publicRepository?: { workItemKey?: string },
): BridgeCard {
  const answer = card.currentAnswer;
  const asks = card.asked === 'answer' || card.asked === 'answer_with_confirmation';
  // A cure card that asks nothing keeps an older answer as it is: there is nothing to change.
  const asked = asks || (Boolean(answer) && !cure);
  return {
    soreSpotId: card.soreSpotId,
    // No person's name crosses the bridge: a pull request may be public.
    lines: cardStoryLines(card, { named: false, publicRepository }),
    answerable: canAnswer && asked,
    ...(cure ? { cure: true } : {}),
    ...(card.covers ? { covers: card.covers.entryIds } : {}),
    answer: answer
      ? {
          kind: answer.kind,
          line: answer.line,
          unconfirmed: Boolean(answer.unconfirmed),
          ...(!answer.unconfirmed && answer.confirmedBy && answer.confirmedAt
            ? {
                confirmedOn: `${formatDate(answer.confirmedAt)}, ${answer.confirmedAt.slice(11, 16)} UTC`,
              }
            : {}),
        }
      : undefined,
  };
}

export function toBridgeReply(result: CheckResult, where: ReplyWhere = {}): BridgeCheckReply {
  // The cure's own cards answer as any other at a level that asks, with "the follow-up's fix".
  const cured = new Set(result.curedSoreSpots ?? []);
  return {
    kind: 'check',
    outcome: result.outcome,
    passes: PASSING.has(result.outcome),
    summary: summaryOf(result),
    cards: result.cards.map((card) =>
      toBridgeCard(
        card,
        !result.rehearsal,
        cured.has(card.soreSpotId),
        where.publicRepository ? { workItemKey: result.workItem?.key } : undefined,
      ),
    ),
    workItemKey: result.workItem?.key,
  };
}
