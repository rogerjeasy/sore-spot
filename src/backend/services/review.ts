/**
 * The review service: everything the incident owner decides. Words, the roles of linked
 * work, the footprint, the stopgap and the audience (architecture, section 5.2).
 * Every decision here exists only on a screen, so no agent can make one.
 */
import type { ReviewInput, RhymeInput, FileInput } from '../../shared/views/review';
import { canEdit } from '../jira/viewerReader';
import { enqueue } from '../jobs/queue';
import type { Requester } from '../requester';
import { saveCardVersion } from '../store/catalogue/cards';
import { addEntry, listEntries, placeKeyOf, updateEntry } from '../store/catalogue/footprint';
import { findSoreSpot, updateSoreSpot } from '../store/catalogue/soreSpots';
import { listRoles, setRole } from '../store/catalogue/workItems';
import { nowIso } from '../store/db';
import { recordDecision } from '../store/ledger/decisions';
import type { FootprintEntryRow, SoreSpotWithState } from '../store/rows';
import type { Settled } from './lifecycle';
import { settle } from './lifecycle';
import { UserError } from './workItems';

type Place = (FileInput | RhymeInput) & { kind: 'file' | 'rhyme' };

function validate(input: ReviewInput): void {
  if (!input.whatHappened.trim())
    throw new UserError('Say what happened, in two or three sentences.');
  if (!input.watchFor.trim())
    throw new UserError('Say what to watch for, in one or two sentences.');
  if (!input.team.trim()) throw new UserError('Name the team to ask.');
  const unexplained = input.rhymes.find((rhyme) => !rhyme.reason.trim());
  if (unexplained)
    throw new UserError(`Say in one line why the same cause lives in ${unexplained.path}.`);
  const unnamed = [...input.files, ...input.rhymes].find((place) => !place.path.trim());
  if (unnamed) throw new UserError('Every place needs a file path.');
}

async function requireOwner(soreSpotId: string): Promise<SoreSpotWithState> {
  const soreSpot = await findSoreSpot(soreSpotId);
  if (!soreSpot) throw new UserError('This sore spot no longer exists.');
  // Rights are checked on every request. Whoever may edit the incident may decide.
  if (!(await canEdit(soreSpot.incidentId))) {
    throw new UserError('Reviewing a sore spot needs the right to edit its incident.');
  }
  return soreSpot;
}

const placesOf = (input: ReviewInput): Place[] => [
  ...input.files.map((file) => ({ ...file, kind: 'file' as const })),
  ...input.rhymes.map((rhyme) => ({ ...rhyme, kind: 'rhyme' as const })),
];

const describe = (place: Place) => ({
  kind: place.kind,
  label: place.label?.trim() || undefined,
  reason: 'reason' in place ? place.reason.trim() : undefined,
  watchFor: ('watchFor' in place && place.watchFor?.trim()) || undefined,
});

/** Brings the stored files and same-cause places in line with what the owner approved. */
async function reconcilePlaces(
  soreSpot: SoreSpotWithState,
  wanted: readonly Place[],
  by: Requester,
): Promise<void> {
  const existing = (await listEntries(soreSpot.id)).filter((entry) => entry.kind !== 'service');
  const existingByKey = new Map(
    existing.map((entry: FootprintEntryRow) => [entry.placeKey, entry]),
  );
  const wantedKeys = new Set(wanted.map((place) => placeKeyOf(place)));
  for (const place of wanted) {
    const known = existingByKey.get(placeKeyOf(place));
    if (known) await updateEntry(known.id, { ...describe(place), status: 'approved' });
    else await addPlace(soreSpot.id, place, by);
  }
  // A place the owner took out stops matching. Touches already counted there stay.
  const dropped = existing.filter(
    (entry) => !wantedKeys.has(entry.placeKey) && entry.status !== 'removed',
  );
  for (const entry of dropped) await updateEntry(entry.id, { status: 'removed' });
}

const addPlace = (soreSpotId: string, place: Place, by: Requester) =>
  addEntry({
    soreSpotId,
    ...describe(place),
    path: place.path,
    repository: place.repository?.trim() || undefined,
    source: 'owner',
    status: 'approved',
    addedByAccountId: by.accountId,
    addedByName: by.name,
  });

async function saveRoles(input: ReviewInput): Promise<void> {
  const known = new Set((await listRoles(input.soreSpotId)).map((role) => role.workItemId));
  const changes = input.roles.filter((role) => known.has(role.workItemId));
  for (const { workItemId, role, codeStatement } of changes) {
    await setRole(input.soreSpotId, workItemId, { role, codeStatement });
  }
}

async function saveWords(
  input: ReviewInput,
  soreSpot: SoreSpotWithState,
  by: Requester,
): Promise<void> {
  // Titles are copied into the card version, so a later edit in Jira reaches nobody unapproved.
  await saveCardVersion({
    soreSpotId: soreSpot.id,
    whatHappened: input.whatHappened.trim(),
    watchFor: input.watchFor.trim(),
    incidentTitle: soreSpot.incidentTitle,
    status: 'approved',
    authorAccountId: by.accountId,
    authorName: by.name,
    approvedByAccountId: by.accountId,
    approvedByName: by.name,
    approvedAt: nowIso(),
  });
}

/** The owner approves. The sore spot opens, or heals at once if nothing is left unfinished. */
export async function approveReview(input: ReviewInput, by: Requester): Promise<Settled> {
  validate(input);
  const soreSpot = await requireOwner(input.soreSpotId);
  const places = placesOf(input);
  await saveRoles(input);
  await reconcilePlaces(soreSpot, places, by);
  await updateSoreSpot(soreSpot.id, {
    audience: input.audience,
    team: input.team.trim(),
    stopgap: input.stopgap?.trim() || undefined,
  });
  await saveWords(input, soreSpot, by);
  await recordDecision({
    soreSpotId: soreSpot.id,
    kind: 'approve',
    byAccountId: by.accountId,
    byName: by.name,
    detail: { audience: input.audience, places: places.length, roles: input.roles },
    world: soreSpot.world,
  });
  const settled = await settle({ soreSpot, current: soreSpot.state }, { cause: 'review' });
  const workItemIds = input.roles.map((role) => role.workItemId);
  await enqueue({ type: 'mark', issueIds: [soreSpot.incidentId, ...workItemIds] });
  await enqueue({ type: 'fields', followUpIds: workItemIds });
  return settled;
}
