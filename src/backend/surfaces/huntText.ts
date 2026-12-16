/** What the hunt tools say back to an agent: the brief to search with, and what was kept. */
import { sampleNoteOf } from '../../shared/sampleWorldWords';
import type { HuntBrief } from '../../shared/views/hunt';
import type { SampleWorldId } from '../../shared/views/start';
import type { HuntReportResult } from '../services/huntAgent';

const list = (title: string, items: readonly string[]): string[] =>
  items.length ? [`${title}:`, ...items.map((item) => `- ${item}`)] : [];

export function renderBrief(brief: HuntBrief, sampleWorld?: SampleWorldId): string {
  return [
    `Hunt ${brief.huntId}. Search the repository for other places where this cause lives.`,
    `The cause, in the incident owner's approved words: ${brief.cause}`,
    ...list('Signs of it in code, from places already approved', brief.signs),
    ...list('Repositories', brief.repositories),
    ...list('Services', brief.services),
    ...list('Already known, do not report', brief.known),
    'Places already proposed or turned down are left out on Sore Spot’s side; you need not track them.',
    'Report with report-hunt: the huntId, and one place per line as "path | one line of why".',
    'Report only places where the same cause lives. At most 20. Nothing found is a fine report: say so to the person.',
    'Each place warns nobody until the incident owner approves it.',
    ...(brief.world === 'sample' ? [sampleNoteOf(sampleWorld)] : []),
  ].join('\n');
}

export function renderHuntReport({ soreSpot, added, dropped }: HuntReportResult): string {
  const owner = soreSpot.ownerName ?? 'The incident’s owner';
  return [
    added.length
      ? `Proposed: ${added.map((p) => p.path).join(', ')}. ${owner} is told on the incident.`
      : 'Nothing new was proposed.',
    ...dropped.map((d) => `Left out ${d.path}: ${d.why}.`),
    'A proposed place warns nobody until the incident’s owner approves it at review.',
  ].join('\n');
}
