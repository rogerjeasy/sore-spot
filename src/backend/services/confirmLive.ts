/**
 * Evidence E4 (architecture, section 7.4): someone who may decide confirms a follow-up is
 * live. The last resort, offered only where a deployment record cannot be written or read:
 * the test pipeline's record failed, or the site has neither a pipeline nor the test one.
 * It is a named person's statement, and every screen says "confirmed live by", never "deployed".
 */
import type { EvidenceKind } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import { canEdit } from '../jira/viewerReader';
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
}

/**
 * Whether "Confirm it is live" is offered on this follow-up. Not where a change record was read
 * for it (E5): a record says where it runs, and a person's word does not overrule it.
 */
export async function confirmOffered(offer: Offer, settings: EffectiveSettings): Promise<boolean> {
  const { item } = offer;
  if (!offer.mayDecide || offer.counts || item.declined || item.statusCategory !== 'done')
    return false;
  if (offer.evidenceKind === 'E5') return false;
  return recordsUnavailable(item, settings);
}

async function loadFollowUp(followUpId: string, settings: EffectiveSettings) {
  const item = await findWorkItem(followUpId);
  const roles = (await listRolesOfWorkItems([followUpId])).filter(
    (role) => role.role === 'follow_up',
  );
  if (!item || roles.length === 0) throw new UserError('This work item is not a follow-up.');
  const soreSpots = await findSoreSpots(roles.map((role) => role.soreSpotId));
  const followUp = (await loadFollowUps(soreSpots, settings)).find((f) => f.item.id === item.id);
  const rights = await Promise.all(soreSpots.map((soreSpot) => canEdit(soreSpot.incidentId)));
  return {
    item,
    soreSpots,
    counts: followUp?.evaluation.counts ?? false,
    evidenceKind: followUp?.evaluation.evidence?.kind,
    may: rights.some(Boolean),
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
    },
    settings,
  );
  if (!offered)
    throw new UserError(
      'A confirmation is the last resort, for a follow-up that is done when no deployment record can be written or read.',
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
    world: subject.item.world,
  });
  return settleForWorkItem(subject.item.id, 'lifecycle');
}
