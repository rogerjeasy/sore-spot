/**
 * The one message Sore Spot sends an incident's owner (description, 8.8): when a sore spot
 * is proposed for review. Jira's own notification goes to the incident's assignee and
 * watchers, who may all see the incident. It is requested once per sore spot, ever.
 */
import { plural } from '../../shared/format';
import type { IssueFacts } from '../jira/issueFacts';
import { requestChange } from '../writer/effects';
import { SIGNATURE } from './healing';

export async function noticeProposed(
  soreSpotId: string,
  incident: IssueFacts,
  unfinished: number,
): Promise<void> {
  const lines = [
    `${incident.key} is resolved, and its records show ${plural(unfinished, 'follow-up')} not yet done. Sore Spot proposed a sore spot for it.`,
    'Until you review it, it is a quiet note. Reviewing takes about two minutes: open the Sore Spot panel on this incident and choose Review.',
    'This is the only message Sore Spot sends you about it.',
    SIGNATURE,
  ];
  await requestChange(
    {
      kind: 'notify',
      issueId: incident.id,
      subject: `A sore spot to review: ${incident.key}`,
      lines,
    },
    `proposed:${soreSpotId}`,
  );
}
