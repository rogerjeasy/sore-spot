/**
 * What a batch of cards is built from, read once for all of them: approved words,
 * follow-ups and their pressure, fixes, sibling incidents, and accepted risks.
 */
import type { HealedBefore } from '../../shared/views/card';
import { healedBeforeOf } from './healedBefore';
import type { Asked, CardForm, World } from '../../shared/domain';
import type { AnswerView } from '../../shared/views/card';
import type { EffectiveSettings } from '../../shared/settings';
import { approvedCards } from '../store/catalogue/cards';
import { listEntriesOf } from '../store/catalogue/footprint';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItems, listRolesOf, listRolesOfWorkItems } from '../store/catalogue/workItems';
import type {
  CardVersionRow,
  FootprintEntryRow,
  SoreSpotWithState,
  WorkRoleRow,
} from '../store/rows';
import type { AcceptanceTerms } from './acceptanceTerms';
import { readAcceptance } from './acceptanceTerms';
import type { FollowUp } from './followUps';
import { loadFollowUps } from './followUps';
import type { PressureBook } from './pressure';
import { loadPressure } from './pressure';
import { nameableWithNoViewer, withoutSecurityLevel } from './cardPrivacy';
import { readableIds, visibleToViewer } from './readers';
import { groupBy, toWorkItemRef } from './refs';

export interface CardRequest {
  soreSpot: SoreSpotWithState;
  /** The footprint entries the change touched. Empty when the card is shown for another reason. */
  entries: FootprintEntryRow[];
  /** False for a note at the planning moment, which is shown and never counted. */
  counts?: boolean;
  form: CardForm;
  asked: Asked;
  /** The change is this sore spot's own approved follow-up: "the follow-up's fix" may answer. */
  cure?: boolean;
  /** The change's answer was given for fewer places than it touches now: it is asked again. */
  answerOutgrown?: boolean;
  /** The change's answer was given for another pull request of the same work item. */
  answerOtherPullRequest?: boolean;
  /** Its answer was given while no pull request waited: a pull request's check asks again. */
  answerNoPullRequest?: boolean;
  /** New commits since an answer bound to its head was confirmed: asked again. */
  answerNewCommits?: boolean;
  /** The footprint entries this card matches: what an answer to it is given for. */
  covers?: { entryIds: string[]; names: string[] };
  answer?: AnswerView;
  /**
   * Withheld only because the pull request is in a public repository: anyone allowed the full
   * card elsewhere, so its files and follow-ups' keys and status may still be said.
   */
  publicShareable?: boolean;
}

export interface Sources {
  cards: Map<string, CardVersionRow>;
  followUps: Map<string, FollowUp[]>;
  roles: WorkRoleRow[];
  fixes: Map<string, ReturnType<typeof toWorkItemRef>>;
  books: Map<World, PressureBook>;
  related: Map<string, SoreSpotWithState[]>;
  /** Sore spots with at least one approved file or same-cause place. The rest sit on services. */
  withFiles: Set<string>;
  /** The terms of each accepted sore spot in the batch. */
  acceptances: Map<string, AcceptanceTerms>;
  healedBefore: Map<string, HealedBefore>;
  /** Per sore spot, the follow-ups the person looking may not open: counted, never named. */
  hiddenFollowUps: Map<string, number>;
  /** The follow-ups a public pull request comment may name: none with a security level. */
  publicNameable: Set<string>;
  now: Date;
}

export interface SourceOptions {
  /**
   * A person is looking. Then another incident is named on a card only if they may open it
   * in Jira, asked as them in one batched search.
   */
  viewer?: boolean;
}

/** Of these shared sore spots, the ones whose incident may be named to whoever is looking. */
async function nameable(
  shared: readonly SoreSpotWithState[],
  options: SourceOptions,
): Promise<SoreSpotWithState[]> {
  if (!options.viewer || shared.length === 0) return [...shared];
  const readable = await readableIds(shared);
  return shared.filter((soreSpot) => readable.has(soreSpot.id));
}

/** Other incidents whose sore spot the same follow-up would heal. Shared stories only. */
async function relatedIncidents(
  followUps: readonly FollowUp[],
  options: SourceOptions,
): Promise<Map<string, SoreSpotWithState[]>> {
  const itemIds = [...new Set(followUps.map((followUp) => followUp.item.id))];
  const sharedRoles = await listRolesOfWorkItems(itemIds);
  const others = await findSoreSpots([...new Set(sharedRoles.map((role) => role.soreSpotId))]);
  const named = await nameable(
    others.filter((soreSpot) => soreSpot.audience === 'shared'),
    options,
  );
  const shareable = new Map(named.map((soreSpot) => [soreSpot.id, soreSpot]));
  const related = new Map<string, SoreSpotWithState[]>();
  for (const followUp of followUps) {
    const siblings = sharedRoles
      .filter(
        (role) => role.workItemId === followUp.item.id && role.soreSpotId !== followUp.soreSpotId,
      )
      .flatMap((role) => shareable.get(role.soreSpotId) ?? []);
    const known = related.get(followUp.soreSpotId) ?? [];
    related.set(followUp.soreSpotId, [...new Set([...known, ...siblings])]);
  }
  return related;
}

/**
 * The fix of each sore spot, named only where the reader could open it: as the person looking,
 * asked as them; with none looking, only a fix with no security level.
 */
async function fixesOf(
  roles: readonly WorkRoleRow[],
  options: SourceOptions,
): Promise<Sources['fixes']> {
  const fixRoles = roles.filter((role) => role.role === 'fix');
  const items = await findWorkItems(fixRoles.map((role) => role.workItemId));
  const named = await nameableOf(
    items.map((item) => ({ item })),
    options,
  );
  const itemById = new Map(
    items.filter((item) => named.has(item.id)).map((item) => [item.id, item]),
  );
  const fixes: Sources['fixes'] = new Map();
  for (const role of fixRoles) {
    const item = itemById.get(role.workItemId);
    if (item) fixes.set(role.soreSpotId, toWorkItemRef(item));
  }
  return fixes;
}

/** The terms of the accepted sore spots among these. */
async function acceptancesOf(
  soreSpots: readonly SoreSpotWithState[],
): Promise<Sources['acceptances']> {
  const accepted = soreSpots.filter((soreSpot) => soreSpot.state === 'accepted');
  const terms = await Promise.all(accepted.map((soreSpot) => readAcceptance(soreSpot.id)));
  const found: Sources['acceptances'] = new Map();
  accepted.forEach((soreSpot, index) => {
    const held = terms[index];
    if (held) found.set(soreSpot.id, held);
  });
  return found;
}

/**
 * The work items a card may name: to the person looking, those Jira lets them open, asked as
 * them, as the pressure board does. With none looking, only those with no security level, read
 * as the app (cardPrivacy.ts). A failed search names none.
 */
async function nameableOf(
  items: ReadonlyArray<{ item: { id: string } }>,
  options: SourceOptions,
): Promise<Set<string>> {
  if (items.length === 0) return new Set();
  if (!options.viewer) return nameableWithNoViewer(items.map((each) => each.item.id));
  return new Set((await visibleToViewer(items, [])).followUps.map((each) => each.item.id));
}

/** The follow-ups a card may name; the rest are counted, never named. */
async function forViewer(
  followUps: readonly FollowUp[],
  options: SourceOptions,
): Promise<{ shown: FollowUp[]; hidden: Map<string, number> }> {
  const may = await nameableOf(followUps, options);
  const hidden = new Map<string, number>();
  for (const followUp of followUps.filter((each) => !may.has(each.item.id)))
    hidden.set(followUp.soreSpotId, (hidden.get(followUp.soreSpotId) ?? 0) + 1);
  return { shown: followUps.filter((each) => may.has(each.item.id)), hidden };
}

/**
 * The follow-ups a public pull request comment may name by key: read as the app, only those
 * with no security level. Asked only for cards that go to a public repository; a failed read
 * names none.
 */
async function publicNameableOf(
  requests: readonly CardRequest[],
  followUps: readonly FollowUp[],
): Promise<Set<string>> {
  const inPublic = new Set(requests.filter((r) => r.publicShareable).map((r) => r.soreSpot.id));
  const ids = followUps.filter((f) => inPublic.has(f.soreSpotId)).map((f) => f.item.id);
  return ids.length ? withoutSecurityLevel(ids) : new Set();
}

export async function loadSources(
  requests: readonly CardRequest[],
  settings: EffectiveSettings,
  options: SourceOptions = {},
): Promise<Sources> {
  const soreSpots = requests.map((request) => request.soreSpot);
  const ids = soreSpots.map((soreSpot) => soreSpot.id);
  const worlds = [...new Set(soreSpots.map((soreSpot) => soreSpot.world))];
  const now = new Date();
  const [cards, followUps, roles, books, entries] = await Promise.all([
    approvedCards(ids),
    loadFollowUps(soreSpots, settings),
    listRolesOf(ids),
    Promise.all(worlds.map((world) => loadPressure(world, settings, now))),
    listEntriesOf(ids),
  ]);
  const { shown, hidden } = await forViewer(followUps, options);
  return {
    cards: new Map(cards.map((card) => [card.soreSpotId, card])),
    followUps: groupBy(shown, (followUp) => followUp.soreSpotId),
    hiddenFollowUps: hidden,
    publicNameable: await publicNameableOf(requests, shown),
    roles,
    fixes: await fixesOf(roles, options),
    books: new Map(books.map((book) => [book.world, book])),
    related: await relatedIncidents(followUps, options),
    withFiles: new Set(
      entries
        .filter((entry) => entry.kind !== 'service' && entry.status === 'approved')
        .map((entry) => entry.soreSpotId),
    ),
    acceptances: await acceptancesOf(soreSpots),
    healedBefore: await healedBeforeOf(soreSpots),
    now,
  };
}
