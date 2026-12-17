/**
 * The card builder. One card per incident, the same wherever it appears. The words come
 * from the version a person approved; the follow-ups and their pressure come from records.
 */
import { tidyWatchFor } from '../../shared/cardWords';
import { ageInDays } from '../../core/pressure';
import { evidenceLine } from '../../shared/evidenceWords';
import type { EffectiveSettings } from '../../shared/settings';
import { restrictedAnswer } from '../../shared/restrictedAnswer';
import type {
  CardStory,
  CardView,
  FollowUpLine,
  MatchedPlace,
  PublicCardFacts,
  WhyHere,
} from '../../shared/views/card';
import type { CardVersionRow, FootprintEntryRow, SoreSpotWithState } from '../store/rows';
import type { AcceptanceTerms } from './acceptanceTerms';
import type { CardRequest, SourceOptions, Sources } from './cardSources';
import { loadSources } from './cardSources';
import type { FollowUp } from './followUps';
import type { PressureBook } from './pressure';
import { toIncidentRef, toPerson, toRelatedIncident, toWorkItemRef } from './refs';

export type { CardRequest } from './cardSources';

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
    doneInJira:
      !followUp.evaluation.counts &&
      !followUp.item.declined &&
      followUp.item.statusCategory === 'done',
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
  const words = (isSameCauseOnly(entries) && ofPlace) || card?.watchFor;
  return words && tidyWatchFor(words);
}

/** An accepted risk, as the card says it: until when, and who accepted it. */
const acceptedOf = (terms: AcceptanceTerms | undefined): CardStory['accepted'] =>
  terms ? { until: terms.until, by: toPerson(terms.by.accountId, terms.by.name) } : undefined;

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
    servicesOnly: !sources.withFiles.has(soreSpot.id),
    accepted: acceptedOf(sources.acceptances.get(soreSpot.id)),
    healedBefore: sources.healedBefore.get(soreSpot.id),
    ...hiddenOf(soreSpot, sources),
  };
}

/** Follow-ups the person looking may not open: how many, never which. */
const hiddenOf = (soreSpot: SoreSpotWithState, sources: Sources) => {
  const hidden = sources.hiddenFollowUps.get(soreSpot.id) ?? 0;
  return hidden > 0 ? { hiddenFollowUps: hidden } : {};
};

/** A public repository's card: the files it matched, and each unfinished follow-up's status. */
function publicFactsOf(request: CardRequest, sources: Sources): PublicCardFacts {
  const files = request.entries.flatMap((entry) =>
    entry.kind !== 'service' && entry.kind !== 'repo' && entry.path ? [entry.path] : [],
  );
  const open = followUpLines(request.soreSpot, sources).filter(
    (line) => !line.done && !line.declined,
  );
  // Read as the app: a follow-up with a security level is never named in public.
  const named = open.filter((line) => sources.publicNameable.has(line.id));
  // A follow-up no card may name to a reader who is not a person is counted with them.
  const unnamed =
    open.length - named.length + (sources.hiddenFollowUps.get(request.soreSpot.id) ?? 0);
  return {
    files: [...new Set(files)],
    followUps: named.map((line) => ({ key: line.key, doneInJira: Boolean(line.doneInJira) })),
    ...(unnamed > 0 ? { unnamedFollowUps: unnamed } : {}),
  };
}

/** The yes-or-no facts a card carries only when they hold. */
function flagsOf(request: CardRequest) {
  return {
    ...(request.cure ? { cure: true as const } : {}),
    ...(request.answerOutgrown ? { answerOutgrown: true as const } : {}),
    ...(request.answerOtherPullRequest ? { answerOtherPullRequest: true as const } : {}),
    ...(request.answerNoPullRequest ? { answerNoPullRequest: true as const } : {}),
    ...(request.answerNewCommits ? { answerNewCommits: true as const } : {}),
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
    ...flagsOf(request),
    // The ids go back with an answer; the names are file paths, shown only on the full card.
    ...(request.covers
      ? {
          covers: {
            entryIds: request.covers.entryIds,
            ...(request.form === 'restricted' ? {} : { names: request.covers.names }),
          },
        }
      : {}),
    story: request.form === 'restricted' ? undefined : storyOf(request, sources),
    ...(request.form === 'restricted' && request.publicShareable
      ? { inPublic: publicFactsOf(request, sources) }
      : {}),
    // What the viewer is asked, and their answer, belong on every form; a key does not.
    currentAnswer:
      request.form === 'restricted' && request.answer
        ? restrictedAnswer(request.answer)
        : request.answer,
  };
}

export async function buildCards(
  requests: readonly CardRequest[],
  settings: EffectiveSettings,
  options: SourceOptions = {},
): Promise<CardView[]> {
  if (requests.length === 0) return [];
  const sources = await loadSources(requests, settings, options);
  return requests.map((request) => toCard(request, sources));
}
