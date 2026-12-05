/**
 * The agent's side of the hunt: two short tool calls. "Next hunt brief" hands out the cause
 * and its signs, never the story; "report hunt" takes the places in as proposals.
 */
import type { Proposal } from '../../core/hunt';
import { checkReport, parseProposals } from '../../core/hunt';
import { isSilent } from '../../shared/domain';
import { plural, wordFor } from '../../shared/format';
import type { EffectiveSettings } from '../../shared/settings';
import type { HuntBrief } from '../../shared/views/hunt';
import { canComment } from '../jira/viewerReader';
import type { Requester } from '../requester';
import { latestCard } from '../store/catalogue/cards';
import { addEntry, listEntries } from '../store/catalogue/footprint';
import { activeHunts, findHunt, isActive, latestHuntOf } from '../store/catalogue/hunts';
import { markReported, markTaken } from '../store/catalogue/hunts';
import { findSoreSpot } from '../store/catalogue/soreSpots';
import { recordDecision } from '../store/ledger/decisions';
import type { FootprintEntryRow, HuntRow, SoreSpotWithState } from '../store/rows';
import { requestChange } from '../writer/effects';
import { findSoreSpotOfIncident } from './fixFiles';
import { SIGNATURE } from './healing';
import { mayRead } from './readers';
import { UserError } from './workItems';

type Found = { hunt: HuntRow; soreSpot: SoreSpotWithState };

/** A hunt the caller may work on: active, on a sore spot that speaks and that they may read. */
async function usable(hunt: HuntRow | undefined): Promise<Found | undefined> {
  if (!hunt || !isActive(hunt)) return undefined;
  const soreSpot = await findSoreSpot(hunt.soreSpotId);
  if (!soreSpot || isSilent(soreSpot.state) || !(await mayRead(soreSpot))) return undefined;
  return { hunt, soreSpot };
}

async function huntFor(incidentKey?: string): Promise<Found | undefined> {
  if (incidentKey) {
    const soreSpot = await findSoreSpotOfIncident(incidentKey);
    return soreSpot ? usable(await latestHuntOf(soreSpot.id)) : undefined;
  }
  for (const hunt of await activeHunts()) {
    const found = await usable(hunt);
    if (found) return found;
  }
  return undefined;
}

const pathsWith = (
  entries: readonly FootprintEntryRow[],
  keep: (e: FootprintEntryRow) => boolean,
) => [...new Set(entries.filter((e) => e.path && keep(e)).map((e) => e.path ?? ''))].sort();

async function briefOf({ hunt, soreSpot }: Found): Promise<HuntBrief> {
  const [card, entries] = await Promise.all([latestCard(soreSpot.id), listEntries(soreSpot.id)]);
  const approved = entries.filter((entry) => entry.status === 'approved');
  return {
    huntId: hunt.id,
    cause: card?.watchFor ?? '',
    signs: approved.flatMap((entry) => entry.watchFor ?? []),
    repositories: [...new Set(approved.flatMap((entry) => entry.repository ?? []))],
    services: [...new Set(approved.flatMap((entry) => entry.serviceName ?? []))],
    known: pathsWith(entries, (entry) => entry.status !== 'removed'),
    turnedDown: pathsWith(entries, (entry) => entry.status === 'removed'),
    world: soreSpot.world,
  };
}

/** Hands out the next hunt, or the one of a named incident, and marks it taken. */
export async function nextHuntBrief(by: Requester, incidentKey?: string): Promise<HuntBrief> {
  const found = await huntFor(incidentKey);
  if (!found)
    throw new UserError(
      incidentKey ? `No hunt is waiting for ${incidentKey}.` : 'No hunt is waiting for an agent.',
    );
  await markTaken(found.hunt.id, by.accountId);
  return briefOf(found);
}

export interface HuntReportResult {
  soreSpot: SoreSpotWithState;
  added: Proposal[];
  dropped: { path: string; why: string }[];
}

async function requireReportable(huntId: string): Promise<Found> {
  const found = await usable(await findHunt(huntId));
  if (!found) throw new UserError('This hunt is not waiting for a report. Ask for the next brief.');
  // The owner is told on the incident, so a report needs the right to comment there.
  if (!(await canComment(found.soreSpot.incidentId)))
    throw new UserError('Reporting a hunt needs the right to comment on the incident.');
  return found;
}

async function addProposals(soreSpotId: string, accepted: readonly Proposal[], by: Requester) {
  const added: Proposal[] = [];
  for (const proposal of accepted) {
    const entry = await addEntry({
      soreSpotId,
      kind: 'rhyme',
      path: proposal.path,
      reason: proposal.reason,
      source: 'agent',
      status: 'proposed',
      addedByAccountId: by.accountId,
      addedByName: by.name,
    });
    if (entry) added.push(proposal);
  }
  return added;
}

function tellOwner(soreSpot: SoreSpotWithState, added: readonly Proposal[], huntId: string) {
  const count = plural(added.length, 'place');
  return requestChange(
    {
      kind: 'comment',
      issueId: soreSpot.incidentId,
      lines: [
        `A hunt for the same cause proposed ${count}: ${added.map((p) => p.path).join(', ')}.`,
        `${wordFor(added.length, 'It warns', 'They warn')} nobody until the incident’s owner approves ${wordFor(added.length, 'it', 'each one')} in the sore spot’s review.`,
        SIGNATURE,
      ],
    },
    `hunt:${huntId}`,
  );
}

export async function reportHunt(
  huntId: string,
  text: string,
  by: Requester,
  settings: EffectiveSettings,
): Promise<HuntReportResult> {
  const proposals = parseProposals(text);
  if (proposals.length === 0)
    throw new UserError('Name each place on its own line, as "path | one line of why".');
  const { hunt, soreSpot } = await requireReportable(huntId);
  const entries = await listEntries(soreSpot.id);
  const known = new Set(entries.flatMap((entry) => entry.path ?? []));
  const { accepted, dropped } = checkReport(proposals, known, settings.silentFiles);
  const added = await addProposals(soreSpot.id, accepted, by);
  await markReported(hunt.id, added.length);
  await recordDecision({
    soreSpotId: soreSpot.id,
    kind: 'report_hunt',
    byAccountId: by.accountId,
    byName: by.name,
    reason: `A hunt proposed ${plural(added.length, 'place')}`,
    detail: { huntId, added, dropped },
    world: soreSpot.world,
  });
  if (added.length) await tellOwner(soreSpot, added, hunt.id);
  return { soreSpot, added, dropped };
}
