/**
 * Evidence E4 (architecture, section 7.4): someone who may decide confirms a follow-up is
 * live. The last resort, offered only where a deployment record cannot be written or read (the
 * test pipeline's record failed, or the site has neither a pipeline nor the test one), or where
 * Jira's search sees a production deployment and a success and cannot tell they are one.
 * It is a named person's statement, and every screen says "confirmed live by", never "deployed".
 */
import type { FollowUpEvaluation } from '../../core/lifecycle';
import type { EvidenceKind, EvidenceState } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import type { SearchFacts } from '../../core/deploymentSearch';
import { findDeployed, searchWithheldFacts } from '../jira/deployments';
import type { Requester } from '../requester';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItem, listRolesOfWorkItems } from '../store/catalogue/workItems';
import { recordDecision } from '../store/ledger/decisions';
import { hasFailedEffect } from '../store/ledger/effects';
import { recordEvidence } from '../store/ledger/evidence';
import type { WorkItemRow } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { isOwnDemoRecord } from './demoRecords';
import { loadFollowUps } from './followUps';
import { healsThrough, mayEditEvery } from './followUpReach';
import type { Settled } from './lifecycle';
import { settleForWorkItem } from './lifecycle';
import { UserError } from './workItems';

/**
 * No deployment record can be read or written for this follow-up. Sample data and the
 * records Sore Spot made itself can always record one by hand, whatever the site's setting.
 */
export async function recordsUnavailable(
  item: WorkItemRow,
  settings: EffectiveSettings,
): Promise<boolean> {
  const byHand = settings.testPipelineOn || (await isOwnDemoRecord(item));
  if (!byHand && !settings.site.hasDeploymentInfo) return true;
  return byHand && (await hasFailedEffect('deployment', item.id));
}

interface Offer {
  item: WorkItemRow;
  counts: boolean;
  mayDecide: boolean;
  /** The kind of the follow-up's latest evidence, if it has any. */
  evidenceKind?: EvidenceKind;
  /** Its state: a recorded rollback is not overruled by a person's word either. */
  evidenceState?: EvidenceState;
  /** Jira's search finds a production deployment and a success, and withholds a verdict. */
  searchWithheld?: Withheld;
  /**
   * Its latest production deployment came long before it was marked Done (core/lifecycle.ts):
   * an earlier piece of the work shipped, and only a person can say the finished work is live.
   */
  deployedBeforeDone?: boolean;
  /**
   * Jira's search finds a production deployment that Sore Spot cannot date: it was on record
   * before the search was first asked, or before the follow-up was reopened (see pulse.ts).
   */
  undatedDeployment?: boolean;
  /**
   * Its sore spot's approved places name more than one repository: a deployment record speaks
   * for one, so only a person's confirmation heals it (core/lifecycle.ts).
   */
  spansRepositories?: boolean;
}

/** A verdict the search withheld, with what it says of rollbacks. */
export type Withheld = Pick<SearchFacts, 'rolledBack' | 'onlyProduction'>;

/**
 * Every deployment on record is to production, and one was rolled back: whichever came last
 * decides, and the search cannot say which. A person's word does not settle that.
 */
const productionRollback = (withheld: Withheld): boolean =>
  withheld.rolledBack && withheld.onlyProduction;

/**
 * Kept as the confirmation's deployment number: a rollback was already on record when the person
 * confirmed, so a later one cannot be told from it. Zero: none was, and any rollback the search
 * finds later takes the confirmation back.
 */
export const ROLLBACK_ON_RECORD = 1;

/**
 * Jira's search sees a production deployment and a success of this done follow-up, and cannot
 * tell that they are the same one. Only asked where the site has deployment information and
 * nothing else decides; a failed search is no.
 */
export async function searchWithheldFor(
  item: WorkItemRow,
  evaluation: { counts: boolean; verdict: string },
  settings: EffectiveSettings,
): Promise<Withheld | undefined> {
  if (evaluation.counts || evaluation.verdict !== 'awaiting_deployment') return undefined;
  if (!settings.site.hasDeploymentInfo) return undefined;
  try {
    const facts = await searchWithheldFacts(item.id);
    return facts && { rolledBack: facts.rolledBack, onlyProduction: facts.onlyProduction };
  } catch {
    return undefined;
  }
}

/**
 * Jira's search finds a production deployment of this done follow-up that the pulse cannot
 * date: it was on record before the search was first asked about it, or before it was
 * reopened. The search says that one exists, never when, so it may have shipped an earlier piece
 * of the work, and it heals nothing on its own. A failed search is no.
 */
export async function searchUndatedFor(
  item: WorkItemRow,
  evaluation: { counts: boolean; verdict: string; deployedBeforeDoneDays?: number },
  settings: EffectiveSettings,
): Promise<boolean> {
  if (evaluation.counts || evaluation.verdict !== 'awaiting_deployment') return false;
  if (evaluation.deployedBeforeDoneDays !== undefined || !settings.site.hasDeploymentInfo)
    return false;
  // Looked at before and found nothing: the pulse dates what it finds since.
  if (item.deploymentLookedAt && !item.reopenedAt) return false;
  try {
    return (await findDeployed([item.id])).has(item.id);
  } catch {
    return false;
  }
}

/** Why a follow-up with a production deployment Sore Spot cannot date still waits. */
export const undatedLine = (key: string, refused: string | undefined): string =>
  [
    `Jira has a production deployment of ${key} that Sore Spot cannot date: it was on record before Sore Spot first looked, or before ${key} was reopened, and Jira’s search does not say when it happened.`,
    'It may have shipped an earlier piece of the work, so it does not heal on its own: whoever may edit every incident it follows up can confirm the fix is live, or a pipeline can report a new deployment.',
    refused,
  ]
    .filter(Boolean)
    .join(' ');

/**
 * Jira's search found a deployment to production and one that succeeded, and could not tell
 * that they are the same: the panel says so, and whoever may decide can confirm it is live.
 */
export function withheldLine(key: string, refused: string | undefined, withheld: Withheld): string {
  const lines = productionRollback(withheld)
    ? [
        `Jira has a deployment of ${key} to production that succeeded and one that was rolled back, and its search cannot tell which came last.`,
        'It heals on a deployment to production after the rollback.',
      ]
    : [
        `Jira has a deployment of ${key} to production and a deployment that succeeded, but other deployments failed or went elsewhere, so its search cannot tell that production’s succeeded.`,
        ...(withheld.rolledBack
          ? ['A deployment of it was also rolled back, perhaps in production.']
          : []),
        withheld.rolledBack
          ? 'Whoever may edit the incident can confirm it is live, if production runs the fix now.'
          : 'Whoever may edit the incident can confirm it is live.',
      ];
  return [...lines, refused].filter(Boolean).join(' ');
}

/**
 * Whether "Confirm it is live" is offered on this follow-up. Not where a change record was read
 * for it (E5): a record says where it runs, and a person's word does not overrule it. Offered
 * where no deployment record can be written or read, and where Jira's search withholds a
 * verdict on a mixed history: then the person who knows says production's succeeded.
 */
export async function confirmOffered(offer: Offer, settings: EffectiveSettings): Promise<boolean> {
  const { item } = offer;
  const withheld = offer.searchWithheld;
  // A production rollback the search cannot place: a person's word does not settle it, whatever
  // else would offer the confirmation.
  if (withheld && productionRollback(withheld)) return false;
  if (!offer.mayDecide || offer.counts || item.declined || item.statusCategory !== 'done')
    return false;
  if (offer.deployedBeforeDone) return true;
  if (offer.spansRepositories) return offer.evidenceState !== 'rolled_back';
  // A change record that reached production but cannot show it shipped the finished work.
  if (offer.evidenceKind === 'E5') return offer.evidenceState === 'unclear';
  if (offer.undatedDeployment) return true;
  if (withheld) return offer.evidenceState !== 'rolled_back';
  return recordsUnavailable(item, settings);
}

/** What the rule's evaluation says towards the offer: why only a person can say it is live. */
export const offerFlagsOf = (
  evaluation: Pick<FollowUpEvaluation, 'deployedBeforeDoneDays' | 'spansRepositories'> | undefined,
): Pick<Offer, 'deployedBeforeDone' | 'spansRepositories'> => ({
  deployedBeforeDone: evaluation?.deployedBeforeDoneDays !== undefined,
  spansRepositories: evaluation?.spansRepositories === true,
});

async function loadFollowUp(followUpId: string, settings: EffectiveSettings) {
  const item = await findWorkItem(followUpId);
  const roles = (await listRolesOfWorkItems([followUpId])).filter(healsThrough);
  const followUpOf = roles.filter((role) => role.role === 'follow_up');
  if (!item || followUpOf.length === 0) throw new UserError('This work item is not a follow-up.');
  // It heals wherever it counts, a possible follow-up of a sore spot not yet reviewed included.
  const soreSpots = await findSoreSpots([...new Set(roles.map((role) => role.soreSpotId))]);
  const mine = new Set(followUpOf.map((role) => role.soreSpotId));
  const followUp = (
    await loadFollowUps(
      soreSpots.filter((soreSpot) => mine.has(soreSpot.id)),
      settings,
    )
  ).find((f) => f.item.id === item.id);
  return {
    item,
    soreSpots,
    counts: followUp?.evaluation.counts ?? false,
    ...offerFlagsOf(followUp?.evaluation),
    evidenceKind: followUp?.evaluation.evidence?.kind,
    evidenceState: followUp?.evaluation.evidence?.state,
    searchWithheld: followUp
      ? await searchWithheldFor(item, followUp.evaluation, settings)
      : undefined,
    undatedDeployment: followUp
      ? await searchUndatedFor(item, followUp.evaluation, settings)
      : false,
    may: await mayEditEvery(soreSpots),
  };
}

export async function confirmLive(
  followUpId: string,
  how: string,
  by: Requester,
): Promise<Settled[]> {
  const settings = await readSettings();
  const subject = await loadFollowUp(followUpId, settings);
  const offered = await confirmOffered(
    {
      item: subject.item,
      counts: subject.counts,
      mayDecide: subject.may,
      evidenceKind: subject.evidenceKind,
      evidenceState: subject.evidenceState,
      searchWithheld: subject.searchWithheld,
      deployedBeforeDone: subject.deployedBeforeDone,
      undatedDeployment: subject.undatedDeployment,
      spansRepositories: subject.spansRepositories,
    },
    settings,
  );
  if (!offered)
    throw new UserError(
      'A confirmation is the last resort, for a follow-up that is done when no deployment record can be written or read, Jira’s records of it are unclear or undated, its last deployment came long before it was done, or its sore spot spans several repositories.',
    );
  if (!how.trim()) throw new UserError('Say in one line how you know it is live.');
  const line = `Confirmed live by ${by.name ?? 'a named person'}: “${how.trim()}”`;
  for (const soreSpot of subject.soreSpots) {
    await recordDecision({
      soreSpotId: soreSpot.id,
      kind: 'confirm_live',
      byAccountId: by.accountId,
      byName: by.name,
      reason: `${subject.item.itemKey}: ${line}`,
      world: soreSpot.world,
    });
  }
  await recordEvidence({
    workItemId: subject.item.id,
    kind: 'E4',
    state: 'successful',
    readHow: line,
    byAccountId: by.accountId,
    byName: by.name,
    deploymentSeq: subject.searchWithheld?.rolledBack ? ROLLBACK_ON_RECORD : 0,
    world: subject.item.world,
  });
  return settleForWorkItem(subject.item.id, 'lifecycle');
}
