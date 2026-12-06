/** The words for a cure that did not hold, the same for a person and for an agent. */
import { formatDate } from './format';
import type { HealedBefore } from './views/card';

export const healedBeforeLine = (before: HealedBefore): string =>
  `This code healed once before: ${before.key} (${before.title}) healed on ${formatDate(before.healedAt)}, and this incident hurt the same code again. The last cure did not hold, so treat the open follow-ups as the real fix.`;
