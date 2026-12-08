/**
 * The chain reader (architecture, sections 4 and 12; decision Y5). While a person looks at
 * a sore spot, the Teamwork Graph is read as that person for the fix and the follow-ups.
 * Sore Spot keeps a copy, because the graph forgets (constraint C6) and cannot be asked in
 * the background; when the graph cannot answer, the copy is shown with its date.
 */
import type { ChainItem, ChainView } from '../../shared/views/chain';
import type { LinkedCode } from '../jira/teamworkGraph';
import { readLinkedCode } from '../jira/teamworkGraph';
import type { Requester } from '../requester';
import { findSoreSpot } from '../store/catalogue/soreSpots';
import { findWorkItems, listRoles } from '../store/catalogue/workItems';
import type { SoreSpotWithState } from '../store/rows';
import { latestChainSnapshot, saveChainSnapshot } from '../store/support/records';
import { recordGraphEvidence } from './chainEvidence';
import { noteChangeRecords } from './deploymentChanges';
import { settleForWorkItem } from './lifecycle';
import { mayRead } from './readers';
import { toWorkItemRef } from './refs';
import { UserError } from './workItems';

/** A graph call per work item: the fix and a few follow-ups are enough. */
const MAX_ITEMS = 8;

type Shell = Omit<ChainItem, keyof LinkedCode>;

async function shellsOf(soreSpot: SoreSpotWithState): Promise<Shell[]> {
  const roles = (await listRoles(soreSpot.id)).filter(
    (role) => role.role === 'fix' || role.role === 'follow_up',
  );
  const items = new Map(
    (await findWorkItems(roles.map((role) => role.workItemId))).map((item) => [item.id, item]),
  );
  return roles.slice(0, MAX_ITEMS).flatMap((role) => {
    const item = items.get(role.workItemId);
    return item ? [{ workItem: toWorkItemRef(item), role: role.role as Shell['role'] }] : [];
  });
}

const OTHERS_COPY =
  'Its details were read with another person’s rights, so they are shown only to that person.';

/** A copy holds what the graph showed one person: anyone else sees which work, not the details. */
const forViewer = (items: ChainItem[], own: boolean): ChainItem[] =>
  own ? items : items.map((item) => ({ ...item, pullRequests: [], deployments: [] }));

async function fromSnapshot(
  soreSpotId: string,
  note: string,
  viewer: Requester,
): Promise<ChainView> {
  const snapshot = await latestChainSnapshot(soreSpotId);
  if (!snapshot) return { source: 'none', items: [], note, evidenceFor: [] };
  const own = !!viewer.accountId && snapshot.readByAccountId === viewer.accountId;
  return {
    source: 'snapshot',
    readAt: snapshot.readAt,
    items: forViewer((snapshot.payload as ChainItem[]) ?? [], own),
    note: own ? note : `${note} ${OTHERS_COPY}`,
    evidenceFor: [],
  };
}

/** A new copy only when the chain changed: "a newer reading is a new row". */
async function keep(soreSpotId: string, items: ChainItem[], viewer: Requester): Promise<string> {
  const previous = await latestChainSnapshot(soreSpotId);
  const same =
    previous?.readByAccountId === viewer.accountId &&
    JSON.stringify(previous?.payload) === JSON.stringify(items);
  if (previous && same) return previous.readAt;
  return (
    await saveChainSnapshot({
      soreSpotId,
      source: 'graph',
      payload: items,
      readByAccountId: viewer.accountId,
    })
  ).readAt;
}

const UNAVAILABLE =
  'The Teamwork Graph could not be read just now. This is Sore Spot’s last copy of the chain.';
const SAMPLE = 'The sample world’s records are not in the Teamwork Graph.';

const CHANGES_UNREAD = 'Jira Service Management’s change records could not be read just now.';

/**
 * The change records of the fix and the follow-ups, read as the person looking (evidence E5).
 * What is new is recorded, and the follow-ups it moved are evaluated again.
 */
async function readChanges(soreSpot: SoreSpotWithState): Promise<Partial<ChainView>> {
  const reading = await noteChangeRecords([soreSpot.id], 'user');
  for (const workItemId of reading.evidenceFor) await settleForWorkItem(workItemId, 'lifecycle');
  return {
    changeRecords: reading.failed ? [CHANGES_UNREAD] : reading.lines,
    changeRecordsNoted: reading.evidenceFor.length + reading.proposed,
  };
}

export async function readChain(
  soreSpotId: string,
  viewer: Requester,
  cloudId?: string,
): Promise<ChainView> {
  const soreSpot = await findSoreSpot(soreSpotId);
  if (!soreSpot || !(await mayRead(soreSpot)))
    throw new UserError('This sore spot cannot be read.');
  if (soreSpot.world === 'sample') return fromSnapshot(soreSpotId, SAMPLE, viewer);
  const changes = await readChanges(soreSpot);
  return { ...(await readGraph(soreSpot, viewer, cloudId)), ...changes };
}

async function readGraph(
  soreSpot: SoreSpotWithState,
  viewer: Requester,
  cloudId?: string,
): Promise<ChainView> {
  const soreSpotId = soreSpot.id;
  if (!cloudId) return fromSnapshot(soreSpotId, UNAVAILABLE, viewer);
  const shells = await shellsOf(soreSpot);
  try {
    const linked = await Promise.all(
      shells.map((shell) => readLinkedCode(cloudId, shell.workItem.id)),
    );
    const items = shells.map((shell, index) => ({ ...shell, ...(linked[index] as LinkedCode) }));
    const readAt = await keep(soreSpotId, items, viewer);
    const evidenceFor = await recordGraphEvidence(soreSpot, items, viewer);
    return { source: 'graph', readAt, items, evidenceFor };
  } catch (error) {
    console.warn('chain read failed', error instanceof Error ? error.message : error);
    return fromSnapshot(soreSpotId, UNAVAILABLE, viewer);
  }
}
