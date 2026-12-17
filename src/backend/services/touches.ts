/**
 * Touches: the first time a change meets a sore spot, the check records one touch.
 * Later checks by the same change record nothing new, so pressure cannot grow by looking.
 */
import type { Actor, Surface } from '../../shared/domain';
import { enqueue } from '../jobs/queue';
import { actorHash } from '../requester';
import { listRolesOf } from '../store/catalogue/workItems';
import { recordTouch, recordTouchPlaces } from '../store/ledger/touches';
import type { CardRequest } from './cards';
import { changeKeyOf } from './changes';
import type { NamedWorkItem } from './workItems';

export interface TouchContext {
  actor: Actor;
  surface: Surface;
}

/** The file the change touched, in preference to a service or a whole repository. */
const entryOf = (request: CardRequest) =>
  request.entries.find((entry) => entry.kind === 'file' || entry.kind === 'rhyme') ??
  request.entries[0];

const placeOf = (request: CardRequest): string => {
  const entry = entryOf(request);
  return entry?.path ?? entry?.serviceName ?? entry?.repository ?? '';
};

/** The follow-ups whose two fields in Jira may now be out of date. */
export async function refreshPressureFields(soreSpotIds: readonly string[]): Promise<void> {
  const roles = await listRolesOf(soreSpotIds);
  const followUpIds = roles
    .filter((role) => role.role === 'follow_up')
    .map((role) => role.workItemId);
  if (followUpIds.length > 0)
    await enqueue({ type: 'fields', followUpIds: [...new Set(followUpIds)] });
}

export async function recordTouches(
  requests: readonly CardRequest[],
  change: NamedWorkItem,
  context: TouchContext,
): Promise<void> {
  // A touch needs a sore file: a note at the planning moment, and a card shown only
  // because of an earlier touch, add nothing.
  const touching = requests.filter(
    (request) => request.counts !== false && request.entries.length > 0,
  );
  if (touching.length === 0) return;
  // Every place matched, on every check: an answer is given for these (answers.ts).
  await Promise.all(
    touching.map((request) =>
      recordTouchPlaces(
        request.soreSpot.id,
        changeKeyOf(change.item.id),
        request.entries.map((entry) => entry.id),
      ),
    ),
  );
  const hash = await actorHash(context.actor);
  const written = await Promise.all(
    touching.map((request) =>
      recordTouch({
        soreSpotId: request.soreSpot.id,
        changeKey: changeKeyOf(change.item.id),
        workItemId: change.item.id,
        workItemKey: change.item.itemKey,
        workItemTitle: change.item.title,
        actorKind: context.actor.kind,
        actorHash: hash,
        surface: context.surface,
        entryId: entryOf(request)?.id,
        place: placeOf(request),
        world: request.soreSpot.world,
      }),
    ),
  );
  const firstContacts = touching.filter((_, index) => written[index]);
  if (firstContacts.length === 0) return;
  await refreshPressureFields(firstContacts.map((request) => request.soreSpot.id));
  await enqueue({ type: 'mark', issueIds: [change.item.id] });
}
