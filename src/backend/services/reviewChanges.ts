/**
 * What a later review changes that was already decided. Once a sore spot is approved, the
 * owner may change which work counts as a follow-up, or remove a place, by name and with a
 * reason that is kept (description: "What if a team decides not to do a follow-up?").
 */
import type { WorkRoleKind } from '../../shared/domain';
import type { FileInput, ReviewInput, RhymeInput } from '../../shared/views/review';
import type { Requester } from '../requester';
import { listEntries, placeKeyOf } from '../store/catalogue/footprint';
import { findWorkItems, listRoles } from '../store/catalogue/workItems';
import { recordDecision } from '../store/ledger/decisions';
import type { SoreSpotWithState } from '../store/rows';
import { UserError } from './workItems';

export type Place = (FileInput | RhymeInput) & { kind: 'file' | 'rhyme' };

export const placesOf = (input: ReviewInput): Place[] => [
  ...input.files.map((file) => ({ ...file, kind: 'file' as const })),
  ...input.rhymes.map((rhyme) => ({ ...rhyme, kind: 'rhyme' as const })),
];

const ROLE_WORD: Record<WorkRoleKind, string> = {
  fix: 'the fix',
  follow_up: 'a follow-up',
  cleanup: 'cleanup',
  proof: 'the proof',
  possible: 'a possible follow-up',
  other: 'not part of this',
};

export interface ReviewChanges {
  /** "PAY-312: a follow-up → not part of this" */
  roles: string[];
  /** Paths of approved places the owner took out. */
  removed: string[];
}

async function roleChanges(input: ReviewInput): Promise<string[]> {
  const stored = new Map(
    (await listRoles(input.soreSpotId)).map((role) => [role.workItemId, role]),
  );
  const changed = input.roles.filter((wanted) => {
    const before = stored.get(wanted.workItemId);
    if (!before || before.status === 'proposed' || before.role === wanted.role) return false;
    return before.role === 'follow_up' || wanted.role === 'follow_up';
  });
  const keys = new Map(
    (await findWorkItems(changed.map((role) => role.workItemId))).map((item) => [
      item.id,
      item.itemKey,
    ]),
  );
  return changed.map((wanted) => {
    const before = stored.get(wanted.workItemId)?.role ?? 'other';
    return `${keys.get(wanted.workItemId) ?? 'A work item'}: ${ROLE_WORD[before]} → ${ROLE_WORD[wanted.role]}`;
  });
}

async function removedPlaces(input: ReviewInput): Promise<string[]> {
  const wanted = new Set(placesOf(input).map((place) => placeKeyOf(place)));
  return (await listEntries(input.soreSpotId))
    .filter(
      (entry) => (entry.kind === 'file' || entry.kind === 'rhyme') && entry.status === 'approved',
    )
    .filter((entry) => !wanted.has(entry.placeKey))
    .map((entry) => entry.path ?? entry.placeKey);
}

/** Before its first approval nothing is decided yet, so nothing needs a reason. */
export async function changesOf(
  soreSpot: SoreSpotWithState,
  input: ReviewInput,
): Promise<ReviewChanges> {
  if (soreSpot.state === 'proposed') return { roles: [], removed: [] };
  const [roles, removed] = await Promise.all([roleChanges(input), removedPlaces(input)]);
  if ((roles.length || removed.length) && !input.changeReason?.trim())
    throw new UserError(
      'Changing which work counts as a follow-up, or removing a file or service, needs a reason. Say why.',
    );
  return { roles, removed };
}

export async function recordChanges(
  soreSpot: SoreSpotWithState,
  changes: ReviewChanges,
  reason: string | undefined,
  by: Requester,
): Promise<void> {
  const shared = {
    soreSpotId: soreSpot.id,
    byAccountId: by.accountId,
    byName: by.name,
    reason: reason?.trim(),
    world: soreSpot.world,
  };
  if (changes.roles.length)
    await recordDecision({
      ...shared,
      kind: 'change_follow_ups',
      detail: { lines: changes.roles },
    });
  if (changes.removed.length)
    await recordDecision({ ...shared, kind: 'remove_places', detail: { lines: changes.removed } });
}
