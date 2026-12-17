/**
 * The check: one component that answers "does this change touch an open sore spot, and
 * what is asked of whoever is making it?". Every surface calls it and receives the same
 * structure (architecture, section 8). A surface decides only how the result is drawn.
 */
import { cardFormFor, needsAccessCheck } from '../../core/audience';
import { isRecentHealing } from '../../core/healed';
import type { IncidentAccess } from '../../core/audience';
import { decideOutcome, selectCards } from '../../core/outcome';
import { severityLevel, severitySortKey } from '../../core/severity';
import { whatIsAsked } from '../../core/threshold';
import type { Actor, CardForm, CheckOutcome, Surface } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import type { AnswerView, CheckResult } from '../../shared/views/card';
import type { As } from '../jira/client';
import { incidentAccess } from '../jira/viewerReader';
import { loadedSampleWorld } from '../sample/status';
import { entriesByIds } from '../store/catalogue/footprint';
import { placesTouched } from '../store/ledger/touches';
import type { SoreSpotWithState } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { browsableIncidents } from './readers';
import type { CardRequest } from './cards';
import { buildCards } from './cards';
import { restrictedAnswer } from '../../shared/restrictedAnswer';
import { changeKeyOf } from './changes';
import type { GivenAnswer } from './checkAnswers';
import { answersOf, noteCheck, offerConfirmAgain, standing } from './checkAnswers';
import type { Found } from './checkMatch';
import { findTouched } from './checkMatch';
import { screenFields, screenWaitingFor } from './pullRequestBinding';
import { readHealedNotes } from './healedNotes';
import { toWorkItemRef } from './refs';
import { recordTouches } from './touches';
import type { NamedWorkItem } from './workItems';
import { nameWorkItem } from './workItems';

export interface CheckInput {
  actor: Actor;
  surface: Surface;
  /** The work item the change belongs to. Without one, the check is a rehearsal. */
  workItemKey?: string;
  repository?: string;
  paths: readonly string[];
  /** Compute the result and record nothing, as "what an agent receives" does. */
  preview?: boolean;
  /** As whom the work item may be read, in order of preference. */
  readers: readonly As[];
  /**
   * The result is written where anyone who sees the work item reads it, such as a comment.
   * Then every limited sore spot takes its restricted form, whoever asked.
   */
  publicOnly?: boolean;
  /**
   * The result is written where the public may read it, such as a public repository's pull
   * request. Then every sore spot takes its restricted form, shared or not: an incident's story
   * is for the people who may open the incident, and a shared one is shared within the site.
   */
  publicRepository?: boolean;
  /**
   * The pull request the change is, "owner/name#12", when its check says so. An answer given
   * for another pull request of the same work item is asked again.
   */
  pullRequest?: string;
  /** The check names every file of the pull request, not one batch of several. */
  wholeChange?: boolean;
  /** Whether an agent made the change cannot be told: held as an agent's at hands off. */
  maybeAgent?: boolean;
  /** The head commit. On an agent's pull request a new one after the confirmation asks again. */
  headSha?: string;
  /** Of a check sent in several batches: which this is, from 1, and how many there are. */
  batch?: { index: number; count: number };
}

interface Context {
  input: CheckInput;
  settings: EffectiveSettings;
  answers: Map<string, GivenAnswer>;
  /** The change's key, when it has a work item: whose recorded places an answer must cover. */
  changeKey?: string;
  /** The incidents the viewer may open, asked of Jira once for the whole check. */
  browsable?: Set<string>;
}

/**
 * A person is looking: the result is drawn for them and is not written where others read
 * it. Then every sore spot, shared or limited, is shown in full only if they may open its
 * incident, as on every other screen (readers.ts). Without a viewer, as on the pull request
 * check, a shared sore spot speaks and a limited one takes its restricted form.
 */
export const hasViewer = (input: Pick<CheckInput, 'readers' | 'publicOnly'>): boolean =>
  input.publicOnly !== true && input.readers.includes('user');

/** In the sample world the restriction is part of the story, whoever looks. */
const restrictedByStory = (soreSpot: SoreSpotWithState): boolean =>
  needsAccessCheck(soreSpot.audience) && soreSpot.world === 'sample';

/** One batched search, as the viewer, for every incident behind the cards. Failure grants none. */
async function browsableFor(soreSpots: readonly SoreSpotWithState[], input: CheckInput) {
  if (!hasViewer(input)) return undefined;
  const asked = soreSpots.filter((soreSpot) => !restrictedByStory(soreSpot));
  return browsableIncidents(asked.map((soreSpot) => soreSpot.incidentId));
}

/** May the viewer read this sore spot's story? */
function accessFor(
  soreSpot: SoreSpotWithState,
  context: Context,
): Promise<IncidentAccess> | IncidentAccess {
  if (restrictedByStory(soreSpot)) return 'cannot_read';
  if (context.browsable)
    return context.browsable.has(soreSpot.incidentId) ? 'can_read' : 'cannot_read';
  if (!needsAccessCheck(soreSpot.audience)) return 'can_read';
  if (context.input.publicOnly) return 'cannot_read';
  return incidentAccess(soreSpot.incidentId);
}

type Shown = { form: CardForm; publicShareable?: boolean };

/**
 * With a viewer, the incident's own audience decides, so a shared sore spot is asked too. On a
 * public repository every card is withheld, because anyone may read the pull request, not
 * because the incident is restricted (toBridgeReply says so). One that would be shown in full
 * elsewhere may still name its files and its follow-ups' keys and status.
 */
async function formOf(soreSpot: SoreSpotWithState, context: Context): Promise<Shown> {
  const access = await accessFor(soreSpot, context);
  const audience = context.browsable ? 'limited' : soreSpot.audience;
  const form = cardFormFor({ audience, state: soreSpot.state, access });
  if (context.input.publicRepository !== true) return { form };
  return { form: 'restricted', ...(form === 'restricted' ? {} : { publicShareable: true }) };
}

/**
 * What this card matches, and what an answer to it is given for. A check with files, as a pull
 * request's or an agent's, matches by its own file list and nothing else: that is the merge
 * gate. The panel names no file, so it shows every entry a check of this work item matched,
 * and an answer there covers what the card shows.
 */
async function coversOf(found: Found, context: Context): Promise<CardRequest['covers']> {
  const own = found.entries;
  const recorded =
    context.input.paths.length === 0 && context.changeKey
      ? await placesTouched(found.soreSpot.id, context.changeKey)
      : [];
  const missing = [...new Set(recorded)].filter((id) => !own.some((entry) => entry.id === id));
  const entries = [...own, ...(missing.length ? await entriesByIds(missing) : [])];
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const entryIds = [...byId.keys()].sort();
  const names = entryIds.map((id) => {
    const entry = byId.get(id);
    return entry?.path ?? entry?.serviceName ?? entry?.repository ?? '';
  });
  return { entryIds, names: names.filter(Boolean) };
}

async function toRequest(found: Found, context: Context): Promise<CardRequest> {
  const { soreSpot } = found;
  const { settings, input } = context;
  const level = severityLevel(soreSpot, settings.priorityOrder);
  // A change that only names a sore service is a note: nothing is asked. The cure asks as any
  // change does at its level, so a title naming the follow-up never passes over its own card.
  const asked = found.planningOnly
    ? 'nothing'
    : whatIsAsked({
        state: soreSpot.state,
        level,
        actor: input.actor.kind,
        rules: settings,
        maybeAgent: input.maybeAgent,
      });
  const shown = await formOf(soreSpot, context);
  const given = context.answers.get(soreSpot.id);
  const matched = await coversOf(found, context);
  const { answer, askedAgain } = standing(given, {
    planningOnly: found.planningOnly,
    matched: matched?.entryIds ?? [],
    pullRequest: input.pullRequest,
    headSha: input.headSha,
    byAgent: input.actor.kind === 'agent' || input.maybeAgent === true,
  });
  return {
    soreSpot,
    entries: found.entries,
    counts: !found.planningOnly,
    ...shown,
    asked,
    ...(found.isCure ? { cure: true } : {}),
    ...askedAgain,
    covers: matched,
    answer:
      input.publicOnly === true && shown.form === 'restricted' ? withoutWords(answer) : answer,
  };
}

/**
 * An answer's own words, and what it waits for, belong to the story: text written where
 * anyone may read it leaves them out of a restricted card. Its kind and whether a person
 * confirmed it stay, so the answer still counts.
 */
const withoutWords = (answer: AnswerView | undefined): AnswerView | undefined =>
  answer && { ...restrictedAnswer(answer), line: '', boundToPullRequest: undefined };

function outcomeOf(requests: readonly CardRequest[], cured: ReadonlySet<string>): CheckOutcome {
  const cards = requests.map((request) => ({
    state: request.soreSpot.state,
    asked: request.asked,
    answered: request.answer !== undefined && !request.answer.unconfirmed,
    waiting: request.answer?.kind === 'waiting',
    cure: cured.has(request.soreSpot.id),
  }));
  return decideOutcome(cards);
}

/** Most severe first, then newest. At most three cards, with a count of the rest. */
function choose(requests: readonly CardRequest[], settings: EffectiveSettings) {
  const ordered = selectCards(
    requests.map((request) => ({
      request,
      severityKey: severitySortKey(request.soreSpot, settings.priorityOrder),
      occurredAt: request.soreSpot.occurredAt,
    })),
  );
  return { shown: ordered.shown.map((each) => each.request), more: ordered.more };
}

/** Sample records name their world, so an agent is never told the wrong one. */
async function sampleOf(soreSpots: readonly SoreSpotWithState[]) {
  if (!soreSpots.some((soreSpot) => soreSpot.world === 'sample')) return undefined;
  return { world: await loadedSampleWorld() };
}

const keyOf = (change: NamedWorkItem | undefined): string | undefined =>
  change && changeKeyOf(change.item.id);

/** What a check of a named change records: the places it touched, and a waiting pull request. */
async function recordCheck(
  change: NamedWorkItem | undefined,
  requests: CardRequest[],
  input: CheckInput,
  outcome: CheckOutcome,
): Promise<void> {
  if (!change) return;
  await recordTouches(requests, change, input);
  await noteCheck(change, input, outcome);
}

export async function check(input: CheckInput): Promise<CheckResult> {
  const settings = await readSettings();
  const change = input.workItemKey
    ? await nameWorkItem(input.workItemKey, settings, input.readers)
    : undefined;
  const [touched, answers] = await Promise.all([
    findTouched(input, change, settings),
    answersOf(change, { ...input, binds: input.preview !== true }),
  ]);
  const live = touched.found.map((found) => found.soreSpot);
  // Only a healing a check may still name is worth asking Jira about.
  const healed = touched.healed.filter((soreSpot) => isRecentHealing(soreSpot, new Date()));
  const browsable = await browsableFor([...live, ...healed], input);
  const context: Context = { input, settings, answers, browsable, changeKey: keyOf(change) };
  const requests = await Promise.all(touched.found.map((found) => toRequest(found, context)));
  const rehearsal = input.preview === true || change === undefined;
  // The sore spots this change is a follow-up of. Only their cards are exempt.
  const cured = new Set(touched.found.filter((found) => found.isCure).map((f) => f.soreSpot.id));
  const isCure = cured.size > 0;
  const outcome = outcomeOf(requests, cured);
  // A rehearsal records nothing.
  if (!rehearsal) await recordCheck(change, requests, input, outcome);
  const { shown, more } = choose(requests, settings);
  const ref = change ? toWorkItemRef(change.item) : undefined;
  const notes = await readHealedNotes({
    healed,
    live,
    settings,
    formOf: async (soreSpot) => (await formOf(soreSpot, context)).form,
  });
  const waiting = await screenWaitingFor(change?.item.id, input.surface, shown.length);
  const cards = offerConfirmAgain(shown, answers, waiting.heads);
  return {
    outcome,
    cards: await buildCards(cards, settings, { viewer: browsable !== undefined }),
    moreCount: more,
    rehearsal,
    matchedByPathOnly: touched.matchedByPathOnly,
    ambiguousRepository: touched.ambiguousRepository,
    workItem: ref,
    cureFor: isCure && ref ? [ref] : undefined,
    curedSoreSpots: isCure ? [...cured] : undefined,
    waitingFor: shown.find((request) => request.answer?.kind === 'waiting')?.answer?.waitingFor,
    healed: notes.length > 0 ? notes : undefined,
    sample: await sampleOf([...live, ...healed]),
    ...screenFields(
      waiting,
      shown.every((request) => request.form === 'restricted'),
    ),
  };
}
