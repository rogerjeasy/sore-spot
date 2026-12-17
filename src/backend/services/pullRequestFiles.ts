/**
 * "Which files did the fix change?", answered by the merge itself. When a pull request that
 * names an incident, or the work item that fixed it, is merged, the Bitbucket companion sends
 * its files through the signed bridge. They arrive as proposed places, exactly like an
 * agent's report: they match nothing, and warn nobody, until the incident's owner approves.
 *
 * The bridge acts as the app, so no person's rights are checked: a signed, fresh request is
 * trusted, and it can only propose. A follow-up (the cure) is not the fix, so a key that is
 * only a follow-up proposes nothing.
 */
import type { BridgeFixFilesReply, BridgeFixFilesRequest } from '../../shared/bridge/protocol';
import { isSilent } from '../../shared/domain';
import { plural, wordFor } from '../../shared/format';
import { isPlainPath } from '../../core/paths';
import { findSoreSpots, listSoreSpots } from '../store/catalogue/soreSpots';
import {
  findWorkItemByKey,
  listRolesOfWorkItems,
  noteCodeChange,
} from '../store/catalogue/workItems';
import { nowIso } from '../store/db';
import { recordDecision } from '../store/ledger/decisions';
import type { SoreSpotWithState } from '../store/rows';
import { requestChange } from '../writer/effects';
import type { ScopeBinding } from './bridgeScope';
import { soreSpotsInScope } from './bridgeScope';
import { MAX_FILES, proposeFiles } from './fixFiles';

/** "pull request #12 in acme/payments": kept with each place, and named in the history. */
export const pullRequestLine = (request: BridgeFixFilesRequest): string =>
  `pull request #${request.pullRequestId} in ${request.repository}`;

/** The same comment, however often the bridge retries: one per pull request and incident. */
const causeOf = (request: BridgeFixFilesRequest): string =>
  `pull-request-files:${request.repository.slice(0, 100)}#${request.pullRequestId}`;

/** The sore spots a key names: as their incident, or as the work item in the role of the fix. */
async function soreSpotsNamedBy(keys: readonly string[]): Promise<SoreSpotWithState[]> {
  const soreSpots = await listSoreSpots();
  const items = (await Promise.all(keys.map((key) => findWorkItemByKey(key)))).filter(
    (item) => item !== undefined,
  );
  const itemIds = items.map((item) => item.id);
  const fixedBy = new Set(
    (await listRolesOfWorkItems(itemIds))
      .filter((role) => role.role === 'fix')
      .map((role) => role.soreSpotId),
  );
  const named = new Set(keys);
  return soreSpots.filter(
    (soreSpot) =>
      named.has(soreSpot.incidentKey) ||
      itemIds.includes(soreSpot.incidentId) ||
      fixedBy.has(soreSpot.id),
  );
}

function linkLine(request: BridgeFixFilesRequest): string[] {
  return request.link ? [`The pull request: ${request.link}`] : [];
}

async function tellTooLarge(soreSpot: SoreSpotWithState, request: BridgeFixFilesRequest) {
  await requestChange(
    {
      kind: 'comment',
      issueId: soreSpot.incidentId,
      lines: [
        `The merged ${pullRequestLine(request)} changed more than ${MAX_FILES} files, too many to propose as the places this incident's fix changed.`,
        'The files the fix was about can be named in the sore spot’s review.',
        ...linkLine(request),
        '— Sore Spot',
      ],
    },
    causeOf(request),
  );
}

async function tellOwner(
  soreSpot: SoreSpotWithState,
  request: BridgeFixFilesRequest,
  added: readonly string[],
) {
  await requestChange(
    {
      kind: 'comment',
      issueId: soreSpot.incidentId,
      lines: [
        `The merged ${pullRequestLine(request)} proposed ${plural(added.length, 'file')} this incident's fix changed: ${added.join(', ')}.`,
        `${wordFor(added.length, 'It warns', 'They warn')} nobody until the incident’s owner approves ${wordFor(added.length, 'it', 'them')} in the sore spot’s review.`,
        ...linkLine(request),
        '— Sore Spot',
      ],
    },
    causeOf(request),
  );
}

/** Proposes the pull request's files to one sore spot. Returns how many were new. */
async function proposeTo(
  soreSpot: SoreSpotWithState,
  request: BridgeFixFilesRequest,
): Promise<number> {
  const paths = request.paths.filter(isPlainPath);
  if (paths.length > MAX_FILES) {
    await tellTooLarge(soreSpot, request);
    return 0;
  }
  const line = pullRequestLine(request);
  const { added } = await proposeFiles({
    soreSpot,
    paths,
    repository: request.repository,
    source: 'pull_request',
    by: {},
    reason: line,
  });
  if (added.length === 0) return 0;
  await recordDecision({
    soreSpotId: soreSpot.id,
    kind: 'report_files',
    reason: `${plural(added.length, 'file')} proposed by the merged ${line}: ${added.join(', ')}`,
    detail: {
      paths: added,
      repository: request.repository,
      pullRequest: { id: request.pullRequestId, title: request.title, link: request.link },
    },
    world: soreSpot.world,
  });
  await tellOwner(soreSpot, request, added);
  return added.length;
}

/**
 * A merged pull request that names a work item is the latest code change Sore Spot knows for
 * it: a deployment before now did not ship it (core/lifecycle.ts). It is kept on each of the
 * work item's roles, whatever the role, so a merge while a follow-up is only "possible" still
 * holds once the owner approves it; and only for the sore spots the request may speak of (the
 * bridge's scope), so one repository's merge never holds back another repository's sore spot.
 * A later time can only hold a follow-up back until a later deployment: it never heals.
 */
async function noteCodeChanges(
  request: BridgeFixFilesRequest,
  binding: ScopeBinding,
): Promise<void> {
  const at = nowIso();
  for (const key of new Set(request.keys)) {
    const item = await findWorkItemByKey(key);
    if (!item) continue;
    const roles = await listRolesOfWorkItems([item.id]);
    if (roles.length === 0) continue;
    const soreSpots = await findSoreSpots([...new Set(roles.map((role) => role.soreSpotId))]);
    for (const soreSpot of await soreSpotsInScope(soreSpots, binding))
      await noteCodeChange(soreSpot.id, item.id, at);
  }
}

/**
 * A scoped pairing's pull request proposes only to sore spots whose places name its own
 * repository, or none: another repository's sore spots are not its to speak of.
 */
export async function receivePullRequestFiles(
  request: BridgeFixFilesRequest,
  binding?: ScopeBinding,
): Promise<BridgeFixFilesReply> {
  const reply: BridgeFixFilesReply = { kind: 'fix_files', soreSpots: 0, proposed: 0 };
  if (request.keys.length === 0) return reply;
  await noteCodeChanges(request, binding);
  if (request.paths.length === 0) return reply;
  // A healed or retired sore spot is silent: files proposed now would warn nobody.
  const named = (await soreSpotsNamedBy(request.keys)).filter((each) => !isSilent(each.state));
  const open = await soreSpotsInScope(named, binding);
  for (const soreSpot of open) {
    reply.soreSpots += 1;
    reply.proposed += await proposeTo(soreSpot, request);
  }
  return reply;
}
