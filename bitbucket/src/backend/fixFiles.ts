/**
 * When a pull request is merged, the files it changed may be the answer to "which files did the
 * fix change?". If its title or branch names Jira work items, the companion sends the files to
 * Sore Spot, which proposes them to the sore spot of a named incident, or of the incident a
 * named work item fixed. Nothing is decided here: the incident's owner approves at review.
 *
 * A trigger has nobody to tell, so it never throws: it logs, and stops.
 */
import type { BridgeFixFilesReply } from '../../../src/shared/bridge/protocol';
import { callBridge } from './bridgeClient';
import type { MergeCheckEvent } from './mergeCheck';
import { refOf } from './mergeCheck';
import { readPairing } from './pairing';
import { readChange } from './pullRequest';

/**
 * The fields of avi:bitbucket:fulfilled:pullrequest read here: workspace.uuid,
 * repository.uuid and pullrequest.id. Everything else is read from Bitbucket, as the merge
 * check reads it, so both see the same pull request.
 */
export type MergedEvent = MergeCheckEvent;

async function sendFixFiles(event: MergedEvent): Promise<string> {
  const pairing = await readPairing();
  if (!pairing) return 'not paired';
  const ref = refOf(event);
  const change = await readChange(ref);
  if (change.workItemKeys.length === 0) return 'no work item named';
  if (change.keptPaths.length === 0) return 'no files';
  const reply = await callBridge<BridgeFixFilesReply>(pairing, {
    kind: 'fix_files',
    repository: change.repository,
    pullRequestId: ref.pullRequestId,
    title: change.title,
    link: change.link,
    keys: change.workItemKeys,
    paths: change.keptPaths,
  });
  return `${reply.proposed} files proposed to ${reply.soreSpots} sore spots`;
}

export async function fixFilesTrigger(event: MergedEvent): Promise<void> {
  try {
    const said = await sendFixFiles(event);
    console.info(`merged pull request ${event.pullrequest?.id ?? '?'}: ${said}`);
  } catch (error) {
    console.error(
      'could not send a merged pull request’s files to Sore Spot',
      error instanceof Error ? error.message : error,
    );
  }
}
