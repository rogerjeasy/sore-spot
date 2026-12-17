/**
 * A comment an effect writes, written once. Effects run at least once: a run can write its
 * comment and stop before it is marked done, and the sweep then runs it again. So the comment
 * carries its effect's id as a comment property, and a run that finds it writes nothing.
 */
import { route } from '@forge/api';
import { jiraGet, jiraPost } from './client';
import { toDocument } from './writes';

export const EFFECT_PROPERTY = 'sore-spot-effect';

interface CommentPage {
  comments?: Array<{ properties?: Array<{ key?: string; value?: unknown }> }>;
}

const carries = (properties: CommentPage['comments'], effectId: string): boolean =>
  (properties ?? []).some((comment) =>
    (comment.properties ?? []).some(
      (property) =>
        property.key === EFFECT_PROPERTY &&
        (property.value as { effectId?: unknown } | undefined)?.effectId === effectId,
    ),
  );

/** The newest comments on the work item, with their properties. */
async function hasCommentOf(issueId: string, effectId: string): Promise<boolean> {
  const page = await jiraGet<CommentPage>(
    'app',
    route`/rest/api/3/issue/${issueId}/comment?orderBy=-created&maxResults=100&expand=properties`,
  );
  return carries(page.comments, effectId);
}

export async function addCommentOnce(
  effectId: string,
  issueId: string,
  lines: readonly string[],
  mention?: string,
): Promise<void> {
  if (await hasCommentOf(issueId, effectId)) return;
  await jiraPost('app', route`/rest/api/3/issue/${issueId}/comment`, {
    body: toDocument(lines, mention),
    properties: [{ key: EFFECT_PROPERTY, value: { effectId } }],
  });
}
