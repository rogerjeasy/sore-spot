/**
 * The cure brief (description, section 18.3): everything an agent needs to build a
 * follow-up, taken from what people already approved. The card's words, the places it
 * protects, the stopgap that holds until it ships, and what "healed" means. A limited story
 * stays inside its audience, and in a comment every limited story is left out.
 */
import { formatDate } from '../../shared/format';
import { isSilent } from '../../shared/domain';
import { approvedCards } from '../store/catalogue/cards';
import { listEntriesOf } from '../store/catalogue/footprint';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import type {
  CardVersionRow,
  FootprintEntryRow,
  SoreSpotWithState,
  WorkItemRow,
} from '../store/rows';
import { mayRead } from './readers';
import { groupBy } from './refs';

const HEALED_MEANS =
  'Healed means: this work item is done, and Jira shows a successful production deployment that includes it. If it changes no code, its incident owner says so at review.';
const CHECK_FIRST = (key: string) =>
  `Before changing any file, call check-change with ${key}. This work item is the cure, so its own sore spots ask nothing of it, but other sore spots may.`;

function placeLines(entries: readonly FootprintEntryRow[]): string[] {
  const approved = entries.filter((entry) => entry.status === 'approved');
  const files = approved.filter((entry) => entry.kind === 'file').map((entry) => entry.path);
  const rhymes = approved
    .filter((entry) => entry.kind === 'rhyme')
    .map((entry) => `${entry.path ?? ''}${entry.reason ? ` (${entry.reason})` : ''}`);
  const services = approved.flatMap((entry) => entry.serviceName ?? []);
  return [
    ...(files.length ? [`Files it protects: ${files.join(', ')}.`] : []),
    ...(rhymes.length ? [`Same cause, elsewhere: ${rhymes.join('; ')}.`] : []),
    ...(services.length ? [`Services: ${services.join(', ')}.`] : []),
  ];
}

function storyLines(
  soreSpot: SoreSpotWithState,
  card: CardVersionRow | undefined,
  entries: readonly FootprintEntryRow[],
): string[] {
  return [
    `Incident ${soreSpot.incidentKey} (${formatDate(soreSpot.occurredAt)}): ${soreSpot.incidentTitle}.`,
    ...(card?.whatHappened ? [`What happened: ${card.whatHappened}`] : []),
    ...(card?.watchFor ? [`Watch for: ${card.watchFor}`] : []),
    ...placeLines(entries),
    ...(soreSpot.stopgap
      ? [
          `Stopgap in place until this ships: ${soreSpot.stopgap} Keep it working; once this heals, it can go.`,
        ]
      : []),
  ];
}

const restrictedLine = (soreSpot: SoreSpotWithState): string =>
  `A restricted incident also waits for this follow-up. Ask ${soreSpot.team}.`;

async function mayTell(soreSpot: SoreSpotWithState, publicOnly: boolean): Promise<boolean> {
  return publicOnly ? soreSpot.audience === 'shared' : mayRead(soreSpot);
}

/** The sore spots that still wait for this follow-up. */
export async function waitingSoreSpots(followUpId: string): Promise<SoreSpotWithState[]> {
  const roles = await listRolesOfWorkItems([followUpId]);
  const ids = roles.filter((role) => role.role === 'follow_up').map((role) => role.soreSpotId);
  return (await findSoreSpots([...new Set(ids)])).filter((soreSpot) => !isSilent(soreSpot.state));
}

/**
 * The brief, as lines. `publicOnly` is for text written where anyone who sees the work item
 * reads it: then only shared stories are told.
 */
export async function cureBriefLines(
  followUp: WorkItemRow,
  publicOnly: boolean,
): Promise<string[]> {
  const soreSpots = await waitingSoreSpots(followUp.id);
  const ids = soreSpots.map((soreSpot) => soreSpot.id);
  const [cards, entries, told] = await Promise.all([
    approvedCards(ids),
    listEntriesOf(ids),
    Promise.all(soreSpots.map((soreSpot) => mayTell(soreSpot, publicOnly))),
  ]);
  const cardOf = new Map(cards.map((card) => [card.soreSpotId, card]));
  const entriesOf = groupBy(entries, (entry) => entry.soreSpotId);
  const stories = soreSpots.flatMap((soreSpot, index) =>
    told[index]
      ? storyLines(soreSpot, cardOf.get(soreSpot.id), entriesOf.get(soreSpot.id) ?? [])
      : [restrictedLine(soreSpot)],
  );
  return [
    `Brief for building ${followUp.itemKey}: ${followUp.title}.`,
    soreSpots.length
      ? `It is the promised follow-up of ${soreSpots.length === 1 ? 'one incident' : `${soreSpots.length} incidents`} whose code stays sore until it ships.`
      : 'No open sore spot waits for it any more.',
    ...stories,
    HEALED_MEANS,
    CHECK_FIRST(followUp.itemKey),
  ];
}
