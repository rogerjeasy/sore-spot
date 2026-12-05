/** An incident's own words, as plain text, for the drafter. Read as the app. */
import { route } from '@forge/api';
import { jiraGet } from './client';

interface AdfNode {
  type?: string;
  text?: string;
  content?: AdfNode[];
}

const BLOCKS = new Set(['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote']);

/** The text of a document in Atlassian's format, one line per block. */
export function adfToText(node: AdfNode | undefined): string {
  if (!node) return '';
  if (node.type === 'text') return node.text ?? '';
  const inner = (node.content ?? []).map(adfToText).join('');
  return BLOCKS.has(node.type ?? '') ? `${inner}\n` : inner;
}

export async function readIncidentText(incidentId: string): Promise<string> {
  const issue = await jiraGet<{ fields?: { description?: AdfNode } }>(
    'app',
    route`/rest/api/3/issue/${incidentId}?fields=description`,
  );
  return adfToText(issue.fields?.description).trim();
}
