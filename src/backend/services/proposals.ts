/**
 * Every proposed file waiting for a person, from every sore spot, in one pass (core/proposals).
 * The rights are the ones a single sore spot's review asks: whoever may edit the incident in
 * Jira decides, asked of Jira as the viewer, and asked again for each sore spot on approval.
 */
import type { Proposal, ProposalEntry, ProposalRules } from '../../core/proposals';
import { mayApprove, proposalSource, selectProposals, toApprove } from '../../core/proposals';
import { createSilentFileTest } from '../../core/paths';
import { isSilent } from '../../shared/domain';
import type { World } from '../../shared/domain';
import { approvedLine } from '../../shared/proposalWords';
import type {
  ProposalApproval,
  ProposalItem,
  ProposalWords,
  ProposalsView,
} from '../../shared/views/proposals';
import { canEdit } from '../jira/viewerReader';
import { chunks } from '../jobs/budget';
import type { Requester } from '../requester';
import { latestCard } from '../store/catalogue/cards';
import { draftsOf } from '../store/catalogue/modelDrafts';
import { listEntries, listEntriesOf, updateEntry } from '../store/catalogue/footprint';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { recordDecision } from '../store/ledger/decisions';
import type { SoreSpotWithState } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { isUnfinished, loadFollowUps } from './followUps';
import { isLinkedNoise } from './linkedNoise';
import { requireOwner } from './owner';
import { readableIds, visibleToViewer } from './readers';
import { toIncidentRef, toPerson, toWorkItemRef } from './refs';
import { UserError } from './workItems';

/** Incidents whose edit right is asked of Jira in one look: one call each. */
export const MAX_CHECKED = 50;
/** Jira is asked about this many incidents at once. */
const AT_ONCE = 10;

const rulesOf = async (): Promise<ProposalRules> => ({
  isNoise: createSilentFileTest((await readSettings()).silentFiles),
});

interface Waiting {
  proposals: Proposal[];
  byId: Map<string, SoreSpotWithState>;
  notChecked: number;
}

/** The sore spots among these whose incident the viewer may edit, asked of Jira as them. */
async function decidableOf(soreSpots: readonly SoreSpotWithState[]): Promise<Set<string>> {
  const decidable = new Set<string>();
  for (const batch of chunks(soreSpots, AT_ONCE)) {
    const answers = await Promise.all(batch.map((soreSpot) => canEdit(soreSpot.incidentId)));
    batch.forEach((soreSpot, index) => answers[index] && decidable.add(soreSpot.id));
  }
  return decidable;
}

async function waitingFor(viewer: string | undefined, world: World): Promise<Waiting> {
  const soreSpots = (await listSoreSpots({ world })).filter((each) => !isSilent(each.state));
  const byId = new Map(soreSpots.map((soreSpot) => [soreSpot.id, soreSpot]));
  const none = { proposals: [], byId, notChecked: 0 };
  if (soreSpots.length === 0) return none;
  const entries = await listEntriesOf([...byId.keys()]);
  const all = selectProposals(soreSpots, entries as ProposalEntry[], await rulesOf(), viewer);
  if (all.length === 0) return none;
  // One search for many: an incident the viewer may not open is never asked about one by one.
  const readable = await readableIds(all.flatMap((each) => byId.get(each.soreSpotId) ?? []));
  const candidates = all.filter((each) => readable.has(each.soreSpotId));
  const checked = candidates.slice(0, MAX_CHECKED);
  const decidable = await decidableOf(checked.flatMap((each) => byId.get(each.soreSpotId) ?? []));
  return {
    proposals: mayApprove(checked, decidable),
    byId,
    notChecked: candidates.length - checked.length,
  };
}

/** How many proposals wait for this viewer: the one number Start here and the board show. */
export async function countProposals(world: World = 'real'): Promise<number> {
  return (await waitingFor(undefined, world)).proposals.length;
}

async function wordsOf(soreSpotId: string): Promise<ProposalWords | undefined> {
  const card = await latestCard(soreSpotId);
  if (card?.whatHappened)
    return {
      whatHappened: card.whatHappened,
      watchFor: card.watchFor,
      approved: card.status === 'approved',
    };
  // The model's newest finished draft, read without the model: nothing is asked of it here.
  const drafted = (await draftsOf(soreSpotId)).find((draft) => draft.status === 'done');
  return drafted?.whatHappened
    ? { whatHappened: drafted.whatHappened, watchFor: drafted.watchFor ?? '', approved: false }
    : undefined;
}

const toFile = (entry: ProposalEntry) => ({
  id: entry.id,
  path: entry.path ?? '',
  repository: entry.repository,
  source: proposalSource(entry),
  reason: entry.reason,
  addedBy: entry.source === 'agent' ? { name: entry.addedByName } : undefined,
  addedAt: entry.addedAt,
});

/** Every proposal waiting for this viewer, with its incident, follow-ups, files and words. */
export async function readProposals(
  viewer: string | undefined,
  world: World = 'real',
): Promise<ProposalsView> {
  const { proposals, byId, notChecked } = await waitingFor(viewer, world);
  const settings = await readSettings();
  const soreSpots = proposals.flatMap((each) => byId.get(each.soreSpotId) ?? []);
  const unfinished = (await loadFollowUps(soreSpots, settings)).filter(
    (followUp) => isUnfinished(followUp) && !isLinkedNoise(followUp.item, settings),
  );
  // The shared gate: a follow-up the viewer may not open in Jira is counted, never named.
  const { followUps: visible } = await visibleToViewer(unfinished, []);
  const shown = new Set(visible.map((followUp) => followUp.item.id));
  const distinct = (list: typeof unfinished) => new Set(list.map((each) => each.item.id)).size;
  const items: ProposalItem[] = [];
  for (const proposal of proposals) {
    const soreSpot = byId.get(proposal.soreSpotId) as SoreSpotWithState;
    const all = unfinished.filter((followUp) => followUp.soreSpotId === soreSpot.id);
    const mine = all.filter((followUp) => shown.has(followUp.item.id));
    const hidden = distinct(all) - distinct(mine);
    items.push({
      soreSpotId: soreSpot.id,
      state: soreSpot.state,
      world: soreSpot.world,
      incident: toIncidentRef(soreSpot),
      owner: toPerson(soreSpot.ownerAccountId, soreSpot.ownerName),
      yours: Boolean(viewer) && soreSpot.ownerAccountId === viewer,
      followUps: [
        ...new Map(mine.map((each) => [each.item.id, toWorkItemRef(each.item)])).values(),
      ],
      ...(hidden > 0 ? { hiddenFollowUps: hidden } : {}),
      files: proposal.entries.map(toFile),
      words: await wordsOf(soreSpot.id),
    });
  }
  return { items, notChecked };
}

/** At most this many incidents in one approval, so one call stays inside its time. */
export const MAX_IN_ONE_PASS = 50;

type Outcome = 'approved' | 'refused' | 'already';

async function approveOne(
  approval: ProposalApproval,
  rules: ProposalRules,
  by: Requester,
): Promise<{ outcome: Outcome; files: number }> {
  let soreSpot: SoreSpotWithState;
  try {
    // The same question a single review asks, asked again now: may this person edit it?
    soreSpot = await requireOwner(approval.soreSpotId);
  } catch (error) {
    if (error instanceof UserError) return { outcome: 'refused', files: 0 };
    throw error;
  }
  if (isSilent(soreSpot.state)) return { outcome: 'already', files: 0 };
  const stored = (await listEntries(soreSpot.id)) as ProposalEntry[];
  const chosen = toApprove(stored, approval.entryIds, rules);
  if (chosen.length === 0) return { outcome: 'already', files: 0 };
  for (const entry of chosen) await updateEntry(entry.id, { status: 'approved' });
  const paths = chosen.map((entry) => entry.path ?? '');
  await recordDecision({
    soreSpotId: soreSpot.id,
    kind: 'approve_files',
    byAccountId: by.accountId,
    byName: by.name,
    reason: `${paths.length} proposed ${paths.length === 1 ? 'file' : 'files'}, approved in one pass with other incidents' files`,
    detail: { lines: paths },
    world: soreSpot.world,
  });
  return { outcome: 'approved', files: chosen.length };
}

/** Approves what the person saw, sore spot by sore spot, each under its own rights. */
export async function approveProposals(
  approvals: readonly ProposalApproval[],
  by: Requester,
): Promise<string> {
  const wanted = approvals.filter((each) => each.entryIds.length > 0);
  if (wanted.length === 0) throw new UserError('Nothing was chosen to approve.');
  if (wanted.length > MAX_IN_ONE_PASS)
    throw new UserError(`Approve at most ${MAX_IN_ONE_PASS} incidents at once.`);
  const rules = await rulesOf();
  const done = { files: 0, incidents: 0, refused: 0, alreadyDecided: 0 };
  for (const approval of wanted) {
    const { outcome, files } = await approveOne(approval, rules, by);
    if (outcome === 'approved') {
      done.files += files;
      done.incidents += 1;
    } else if (outcome === 'refused') done.refused += 1;
    else done.alreadyDecided += 1;
  }
  return approvedLine(done);
}
