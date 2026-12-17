/** The result of a check as a whole, and which of its cards are shown. */
import { decideOutcome, selectCards } from '../../core/outcome';
import { severitySortKey } from '../../core/severity';
import type { CheckOutcome } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import type { CardRequest } from './cards';

export function outcomeOf(
  requests: readonly CardRequest[],
  cured: ReadonlySet<string>,
): CheckOutcome {
  const cards = requests.map((request) => ({
    state: request.soreSpot.state,
    asked: request.asked,
    answered: request.answer !== undefined && !request.answer.unconfirmed,
    waiting: request.answer?.kind === 'waiting',
    cure: cured.has(request.soreSpot.id),
  }));
  return decideOutcome(cards);
}

/** Most severe first, then newest. At most three cards, with a count of the rest. */
export function choose(requests: readonly CardRequest[], settings: EffectiveSettings) {
  const ordered = selectCards(
    requests.map((request) => ({
      request,
      severityKey: severitySortKey(request.soreSpot, settings.priorityOrder),
      occurredAt: request.soreSpot.occurredAt,
    })),
  );
  return { shown: ordered.shown.map((each) => each.request), more: ordered.more };
}
