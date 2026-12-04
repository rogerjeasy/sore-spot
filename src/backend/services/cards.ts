/**
 * The card builder. One card per incident, the same wherever it appears. The words come
 * from the version a person approved; the follow-ups and their pressure come from records.
 */
import { ageInDays } from '../../core/pressure';
import type { Asked, CardForm, World } from '../../shared/domain';
import { evidenceLine } from '../../shared/evidenceWords';
import type { EffectiveSettings } from '../../shared/settings';
import type {
  AnswerView,
  CardStory,
  CardView,
  FollowUpLine,
  MatchedPlace,
  WhyHere,
} from '../../shared/views/card';
import { approvedCards } from '../store/catalogue/cards';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItems, listRolesOf, listRolesOfWorkItems } from '../store/catalogue/workItems';
import type {
  CardVersionRow,
  FootprintEntryRow,
  SoreSpotWithState,
  WorkRoleRow,
} from '../store/rows';
import type { FollowUp } from './followUps';
import { loadFollowUps } from './followUps';
import type { PressureBook } from './pressure';
import { loadPressure } from './pressure';
import { groupBy, toIncidentRef, toPerson, toRelatedIncident, toWorkItemRef } from './refs';

export interface CardRequest {
  soreSpot: SoreSpotWithState;
  /** The footprint entries the change touched. Empty when the card is shown for another reason. */
  entries: FootprintEntryRow[];
  /** False for a note at the planning moment, which is shown and never counted. */
  counts?: boolean;
  form: CardForm;
  asked: Asked;
  answer?: AnswerView;
}

interface Sources {
  cards: Map<string, CardVersionRow>;
  followUps: Map<string, FollowUp[]>;
  roles: WorkRoleRow[];
  fixes: Map<string, ReturnType<typeof toWorkItemRef>>;
  books: Map<World, PressureBook>;
  related: Map<string, SoreSpotWithState[]>;
  now: Date;
}

const toPlace = (entry: FootprintEntryRow): MatchedPlace => ({
  entryId: entry.id,
  kind: entry.kind,
  place: entry.path ?? entry.serviceName ?? '',
  label: entry.label,
});

function toLine(followUp: FollowUp, book: PressureBook | undefined, now: Date): FollowUpLine {
  const pressure = book?.rows.find((row) => row.followUp.id === followUp.item.id);
  return {
    ...toWorkItemRef(followUp.item),
    done: followUp.evaluation.counts,
    declined: followUp.item.declined,
    ageDays: ageInDays(followUp.item.createdAt, now),
    owner: toPerson(followUp.item.assigneeAccountId, followUp.item.assigneeName),
    runInto: pressure?.runInto ?? 0,
    waiting: pressure?.workWaiting ?? 0,
    evidenceLine: evidenceLine(followUp.evaluation),
  };
}

/**
 * True where no incident happened in the code being changed: every file the change touches
 * is a same-cause place. A service says where work is planned, not where the code is, so
 * a service that also matched does not change this.
 */
function isSameCauseOnly(entries: readonly FootprintEntryRow[]): boolean {
  const files = entries.filter((entry) => entry.kind !== 'service');
  return files.length > 0 && files.every((entry) => entry.kind === 'rhyme');
}

/** A same-cause place says plainly why it carries the sore spot, and who added it. */
function whyHereOf(entries: readonly FootprintEntryRow[]): WhyHere | undefined {
  const rhyme = entries.find((entry) => entry.kind === 'rhyme');
  if (!rhyme || !isSameCauseOnly(entries)) return undefined;
  return {
    placeLabel: rhyme.label ?? rhyme.path ?? '',
    reason: rhyme.reason ?? '',
    addedBy: toPerson(rhyme.addedByAccountId, rhyme.addedByName) ?? {},
    addedAt: rhyme.addedAt,
  };
}

function followUpLines(soreSpot: SoreSpotWithState, sources: Sources): FollowUpLine[] {
  const book = sources.books.get(soreSpot.world);
  return (sources.followUps.get(soreSpot.id) ?? []).map((followUp) =>
    toLine(followUp, book, sources.now),
  );
}

/** On a same-cause place, the owner may have said what to watch for in that place. */
function watchForOf(
  entries: readonly FootprintEntryRow[],
  card: CardVersionRow | undefined,
): string | undefined {
  const ofPlace = entries.find((entry) => entry.watchFor)?.watchFor;
  return (isSameCauseOnly(entries) && ofPlace) || card?.watchFor;
}

function storyOf(request: CardRequest, sources: Sources): CardStory {
  const { soreSpot, entries } = request;
  const card = sources.cards.get(soreSpot.id);
  const lines = followUpLines(soreSpot, sources);
  return {
    incident: { ...toIncidentRef(soreSpot), title: card?.incidentTitle ?? soreSpot.incidentTitle },
    whatHappened: card?.whatHappened,
    watchFor: watchForOf(entries, card),
    whyHere: whyHereOf(entries),
    stopgap: soreSpot.stopgap,
    stillOpen: lines.filter((line) => !line.done),
    done: lines.filter((line) => line.done),
    also: (sources.related.get(soreSpot.id) ?? []).map(toRelatedIncident),
    owner: toPerson(soreSpot.ownerAccountId, soreSpot.ownerName),
    approvedBy: toPerson(card?.approvedByAccountId, card?.approvedByName),
    approvedAt: card?.approvedAt,
    fix: sources.fixes.get(soreSpot.id),
  };
}

function toCard(request: CardRequest, sources: Sources): CardView {
  const { soreSpot, entries } = request;
  return {
    soreSpotId: soreSpot.id,
    state: soreSpot.state,
    form: request.form,
    world: soreSpot.world,
    sameCause: isSameCauseOnly(entries),
    // A restricted card says that a sore spot exists here and whom to ask. Nothing else.
    places: request.form === 'restricted' ? [] : entries.map(toPlace),
    team: soreSpot.team,
    asked: request.asked,
    story: request.form === 'restricted' ? undefined : storyOf(request, sources),
    currentAnswer: request.answer,
  };
}

/** Other incidents whose sore spot the same follow-up would heal. Shared stories only. */
async function relatedIncidents(
  followUps: readonly FollowUp[],
): Promise<Map<string, SoreSpotWithState[]>> {
  const itemIds = [...new Set(followUps.map((followUp) => followUp.item.id))];
  const sharedRoles = await listRolesOfWorkItems(itemIds);
  const others = await findSoreSpots([...new Set(sharedRoles.map((role) => role.soreSpotId))]);
  const shareable = new Map(
    others
      .filter((soreSpot) => soreSpot.audience === 'shared')
      .map((soreSpot) => [soreSpot.id, soreSpot]),
  );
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

async function fixesOf(roles: readonly WorkRoleRow[]): Promise<Sources['fixes']> {
  const fixRoles = roles.filter((role) => role.role === 'fix');
  const items = await findWorkItems(fixRoles.map((role) => role.workItemId));
  const itemById = new Map(items.map((item) => [item.id, item]));
  const fixes: Sources['fixes'] = new Map();
  for (const role of fixRoles) {
    const item = itemById.get(role.workItemId);
    if (item) fixes.set(role.soreSpotId, toWorkItemRef(item));
  }
  return fixes;
}

async function loadSources(
  requests: readonly CardRequest[],
  settings: EffectiveSettings,
): Promise<Sources> {
  const soreSpots = requests.map((request) => request.soreSpot);
  const ids = soreSpots.map((soreSpot) => soreSpot.id);
  const worlds = [...new Set(soreSpots.map((soreSpot) => soreSpot.world))];
  const now = new Date();
  const [cards, followUps, roles, books] = await Promise.all([
    approvedCards(ids),
    loadFollowUps(soreSpots, settings),
    listRolesOf(ids),
    Promise.all(worlds.map((world) => loadPressure(world, settings, now))),
  ]);
  return {
    cards: new Map(cards.map((card) => [card.soreSpotId, card])),
    followUps: groupBy(followUps, (followUp) => followUp.soreSpotId),
    roles,
    fixes: await fixesOf(roles),
    books: new Map(books.map((book) => [book.world, book])),
    related: await relatedIncidents(followUps),
    now,
  };
}

export async function buildCards(
  requests: readonly CardRequest[],
  settings: EffectiveSettings,
): Promise<CardView[]> {
  if (requests.length === 0) return [];
  const sources = await loadSources(requests, settings);
  return requests.map((request) => toCard(request, sources));
}
