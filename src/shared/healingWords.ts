/** The words for a healing and for a cure that did not hold, the same for a person and an agent. */
import type { DeploymentEvidence, FollowUpEvaluation } from '../core/lifecycle';
import { asSentence, formatDate, personName } from './format';
import type { HealedBefore, HealedNote } from './views/card';
import { LABEL, SENTENCE } from './words';

export const healedBeforeLine = (before: HealedBefore): string =>
  `This code healed once before: ${before.key} (${before.title}) healed on ${formatDate(before.healedAt)}, and this incident hurt the same code again. The last cure did not hold, so treat the open follow-ups as the real fix.`;

/** A healed sore spot on the checked places. It asks nothing and never says code is safe. */
export const HEALED = {
  result: 'nothing open here.',
  nothingOpen: `No recorded incident has left an open sore spot here. ${SENTENCE.notSafe}`,
  restricted: 'a restricted incident’s sore spot on this code has healed.',
  stopgapMayGo: 'Its stopgap is no longer the only protection and may be removed:',
  nothingAsked: 'No answer is asked for it.',
} as const;

const withoutStop = (line: string): string => line.trim().replace(/\.+$/, '');

const lowerFirst = (line: string): string => line.charAt(0).toLowerCase() + line.slice(1);

/** Each record says how the deployment was known. A hand-made record names its person. */
function deployedWords(key: string, evidence: DeploymentEvidence | undefined): string {
  const deployed = `${key} was deployed to production`;
  if (!evidence) return deployed;
  if (evidence.kind === 'E3')
    return `${deployed} (recorded by hand by ${personName(evidence.by, 'a named person')})`;
  if (evidence.kind === 'E4') return `${key} was confirmed live by ${personName(evidence.by)}`;
  if (evidence.kind === 'E2') return `${deployed} (seen in the Teamwork Graph)`;
  // A change record's own words: "Deployed to Production by change ITO-181 (...)".
  if (evidence.kind === 'E5') return `${key} was ${lowerFirst(withoutStop(evidence.readHow))}`;
  return `${deployed} (${withoutStop(evidence.readHow)})`;
}

/** How a follow-up that counts came to count, in a phrase: "FERN-15 was deployed to ...". */
export function shippedWords(
  key: string,
  counted: Pick<FollowUpEvaluation, 'verdict' | 'evidence'>,
): string {
  if (counted.verdict === 'deployed') return deployedWords(key, counted.evidence);
  if (counted.verdict === 'history')
    return `${key} was done before Sore Spot was installed (deployment not checked)`;
  return `${key} was done, with no code to deploy`;
}

const andList = (items: readonly string[]): string =>
  items.length < 2
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`;

/** One line per healed sore spot. A restricted one says only that it healed, and whom to ask. */
export function healedNoteLine(note: HealedNote): string {
  const story = note.story;
  if (!story) return `Healed: ${HEALED.restricted} Ask: ${note.team}. ${HEALED.nothingAsked}`;
  const when = story.shipped.length > 0 ? `, when ${andList(story.shipped)}` : '';
  return [
    `Healed: ${story.incident.key} (${story.incident.title}) healed on ${formatDate(story.healedAt)}${when}.`,
    story.stopgap ? `${HEALED.stopgapMayGo} ${asSentence(story.stopgap)}` : '',
    story.cleanup ? `${LABEL.cleanupTask}: ${story.cleanup.key}.` : '',
    HEALED.nothingAsked,
  ]
    .filter(Boolean)
    .join(' ');
}
