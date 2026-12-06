/**
 * "Which files did the fix change?" Jira cannot see it (description, section 18.2, item 1).
 * A coding agent that has the repository reports the paths. They arrive as proposed places:
 * they match nothing, and warn nobody, until the incident's owner approves them at review.
 * The owner is told on the incident itself, in one comment.
 */
import type { Actor, EntrySource } from '../../shared/domain';
import { plural, wordFor } from '../../shared/format';
import { createSilentFileTest, isPlainPath } from '../../core/paths';
import { readSettings } from '../store/support/settings';
import { canComment } from '../jira/viewerReader';
import type { Requester } from '../requester';
import { addEntry } from '../store/catalogue/footprint';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItemByKey } from '../store/catalogue/workItems';
import { recordDecision } from '../store/ledger/decisions';
import type { SoreSpotWithState } from '../store/rows';
import { requestChange } from '../writer/effects';
import { mayRead } from './readers';
import { UserError } from './workItems';

/** A fix that changed more files than this is better named by a person, at review. */
export const MAX_FILES = 50;

export interface FixFilesReport {
  incidentKey: string;
  paths: readonly string[];
  repository?: string;
  actor: Actor;
  by: Requester;
}

export interface ProposedFiles {
  added: string[];
  known: string[];
  /** Files of a kind that says nothing, such as lock files: never proposed. */
  silent: string[];
}

export interface FixFilesResult extends ProposedFiles {
  soreSpot: SoreSpotWithState;
}

/** Where proposed files came from, and who, if anyone, stands behind them. */
export interface FileProposal {
  soreSpot: SoreSpotWithState;
  paths: readonly string[];
  repository?: string;
  source: EntrySource;
  by: Requester;
  /** One line kept with each place, such as the pull request that changed it. */
  reason?: string;
}

/**
 * The core both reporters share: silent files are dropped, known places are not added twice,
 * and every new place is proposed. A proposed place matches nothing until the owner approves.
 */
export async function proposeFiles(proposal: FileProposal): Promise<ProposedFiles> {
  const isSilentFile = createSilentFileTest((await readSettings()).silentFiles);
  const silent = proposal.paths.filter(isSilentFile);
  const added: string[] = [];
  const known: string[] = [];
  for (const path of proposal.paths.filter((each) => !isSilentFile(each))) {
    const entry = await addEntry({
      soreSpotId: proposal.soreSpot.id,
      kind: 'file',
      repository: proposal.repository,
      path,
      reason: proposal.reason,
      source: proposal.source,
      status: 'proposed',
      addedByAccountId: proposal.by.accountId,
      addedByName: proposal.by.name,
    });
    (entry ? added : known).push(path);
  }
  return { added, known, silent };
}

/** The sore spot of an incident, named by its key. Undefined when none is recorded. */
export async function findSoreSpotOfIncident(key: string): Promise<SoreSpotWithState | undefined> {
  const wanted = key.trim().toUpperCase();
  const [incident, soreSpots] = await Promise.all([findWorkItemByKey(wanted), listSoreSpots()]);
  return soreSpots.find((each) => each.incidentKey === wanted || each.incidentId === incident?.id);
}

async function requireOpenToReport(key: string): Promise<SoreSpotWithState> {
  const found = await findSoreSpotOfIncident(key);
  // Someone who may not read the incident learns nothing, not even that a sore spot exists.
  const soreSpot = found && (await mayRead(found)) ? found : undefined;
  if (!soreSpot) throw new UserError(`No sore spot is recorded for ${key}.`);
  // The report ends in a comment on the incident, so it needs the right to comment there.
  if (!(await canComment(soreSpot.incidentId)))
    throw new UserError('Reporting files needs the right to comment on the incident.');
  if (soreSpot.state === 'healed')
    throw new UserError(
      `The sore spot of ${soreSpot.incidentKey} has healed. Files reported now would warn nobody.`,
    );
  return soreSpot;
}

function requireFew(paths: readonly string[]): void {
  if (paths.length === 0) throw new UserError('Name the files the fix changed.');
  if (paths.length > MAX_FILES)
    throw new UserError(`Report at most ${MAX_FILES} files. Name the ones the fix was about.`);
  const odd = paths.find((path) => !isPlainPath(path));
  if (odd !== undefined)
    throw new UserError('Name each file by its plain path in the repository, such as src/app.py.');
}

const byLine = (by: Requester): string => `an agent working for ${by.name ?? 'a named person'}`;

async function tellOwner(soreSpot: SoreSpotWithState, added: string[], decisionId: string) {
  await requestChange(
    {
      kind: 'comment',
      issueId: soreSpot.incidentId,
      lines: [
        `${plural(added.length, 'file')} this incident's fix changed ${wordFor(added.length, 'was', 'were')} reported: ${added.join(', ')}.`,
        'They warn nobody until the incident’s owner approves them in the sore spot’s review.',
        '— Sore Spot',
      ],
    },
    `files:${decisionId}`,
  );
}

export async function reportFixFiles(report: FixFilesReport): Promise<FixFilesResult> {
  requireFew(report.paths);
  const soreSpot = await requireOpenToReport(report.incidentKey);
  const { added, known, silent } = await proposeFiles({
    soreSpot,
    paths: report.paths,
    repository: report.repository,
    source: 'agent',
    by: report.by,
  });
  if (added.length === 0) return { soreSpot, added, known, silent };
  const decision = await recordDecision({
    soreSpotId: soreSpot.id,
    kind: 'report_files',
    byAccountId: report.by.accountId,
    byName: report.by.name,
    reason: `${plural(added.length, 'file')} reported by ${byLine(report.by)}: ${added.join(', ')}`,
    detail: { paths: added, repository: report.repository },
    world: soreSpot.world,
  });
  await tellOwner(soreSpot, added, decision.id);
  return { soreSpot, added, known, silent };
}
