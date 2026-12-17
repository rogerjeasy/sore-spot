/** The words for a healing and for a cure that did not hold, the same for a person and an agent. */
import type { DeploymentEvidence, FollowUpEvaluation } from '../core/lifecycle';
import { asSentence, formatDate, personName } from './format';
import type { HealedBefore, HealedNote, ShippedFollowUp } from './views/card';
import type { DeploymentStatus } from './views/pressure';
import { LABEL, SENTENCE } from './words';

export const healedBeforeLine = (before: HealedBefore): string =>
  `This code healed once before: ${before.key} (${before.title}) healed on ${formatDate(before.healedAt)}, and this incident hurt the same code again. The last fix did not hold, so treat the open follow-ups as the real fix.`;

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

/** The record a sample world loads for a past deployment. A note shortens it to "sample data". */
export const SAMPLE_DEPLOYMENT = 'Sample data: loaded as a past production deployment.';

/** Each record says how the deployment was known. A hand-made record names its person. */
function deployedWords(evidence: DeploymentEvidence | undefined): string {
  const deployed = 'deployed to production';
  if (!evidence) return deployed;
  if (evidence.kind === 'E3')
    return `${deployed} (recorded by hand by ${personName(evidence.by, 'a named person')})`;
  if (evidence.kind === 'E4') return `confirmed live by ${personName(evidence.by)}`;
  if (evidence.kind === 'E2') return `${deployed} (seen in the Teamwork Graph)`;
  if (evidence.kind === 'E6') return `${deployed} (${lowerFirst(withoutStop(evidence.readHow))})`;
  // A change record's own words: "Deployed to Production by change ITO-181 (...)".
  if (evidence.kind === 'E5') return lowerFirst(withoutStop(evidence.readHow));
  if (evidence.readHow === SAMPLE_DEPLOYMENT) return `${deployed} (sample data)`;
  return `${deployed} (${withoutStop(evidence.readHow)})`;
}

/** How a follow-up that counts came to count, and when: "FERN-15", "deployed to ...". */
export function shippedWords(
  key: string,
  counted: Pick<FollowUpEvaluation, 'verdict' | 'evidence' | 'doneAt'>,
): ShippedFollowUp {
  const at = counted.evidence?.at ?? counted.doneAt;
  if (counted.verdict === 'deployed') return { key, how: deployedWords(counted.evidence), at };
  if (counted.verdict === 'history')
    return { key, how: 'done before Sore Spot was installed (deployment not checked)', at };
  return { key, how: 'done with no code to deploy', at };
}

/**
 * When it healed. One follow-up: "when FERN-15 was deployed ...". Several: the last one, whose
 * finish completed the healing, leads, and the others follow one to a clause.
 */
function whenItHealed(shipped: readonly ShippedFollowUp[]): string {
  const last = shipped.at(-1);
  if (!last) return '.';
  if (shipped.length === 1) return `, when ${last.key} was ${last.how}.`;
  const earlier = shipped.slice(0, -1).map((followUp) => `${followUp.key}, ${followUp.how}`);
  return `, when its last follow-up, ${last.key}, was ${last.how}. Its other follow-ups were finished earlier: ${earlier.join('; ')}.`;
}

/** One line per healed sore spot. A restricted one says only that it healed, and whom to ask. */
export function healedNoteLine(note: HealedNote): string {
  const story = note.story;
  if (!story) return `Healed: ${HEALED.restricted} Ask: ${note.team}. ${HEALED.nothingAsked}`;
  return [
    `Healed: ${story.incident.key} (${story.incident.title}) healed on ${formatDate(story.healedAt)}${whenItHealed(story.shipped)}`,
    story.stopgap ? `${HEALED.stopgapMayGo} ${asSentence(story.stopgap)}` : '',
    story.cleanup ? `${LABEL.cleanupTask}: ${story.cleanup.key}.` : '',
    HEALED.nothingAsked,
  ]
    .filter(Boolean)
    .join(' ');
}

/** What "Record a production deployment" does, said beside the button. */
export const deploymentButtonLine = (status: DeploymentStatus): string =>
  `${
    status.demo
      ? 'No real pipeline deploys a record Sore Spot made.'
      : 'This site has no pipeline that reports to Jira.'
  } The button sends Jira one deployment record for this follow-up, as a pipeline would. ${
    status.alsoMovesToDone
      ? 'It also moves this follow-up to done, as merging its change would. '
      : ''
  }The history will say the deployment was recorded by hand, by you.`;

/** A work item's panel after the follow-up it waited for shipped and let it go. */
export const wasWaitingLine = (followUpKey: string, shippedAt: string): string =>
  `Was waiting on ${followUpKey}, which shipped on ${formatDate(shippedAt)}. Nothing holds this work now.`;

/**
 * On a follow-up that shipped, the sore spots still on its files belong to other incidents. They
 * are listed under a neutral heading, calmly, so "healed" is not read beside a red "Open".
 */
export const OTHER_INCIDENTS = {
  heading: 'Still open on these files, from other incidents',
} as const;

export function afterShipping(view: {
  pressure?: { done: boolean };
  check: { cards: readonly unknown[] };
}): { heading?: string; calm: boolean } {
  const shipped = view.pressure?.done === true && view.check.cards.length > 0;
  return shipped ? { heading: OTHER_INCIDENTS.heading, calm: true } : { calm: false };
}
