/**
 * The agent tools (architecture, section 12). Each is a Rovo action, and the same actions
 * are offered to outside coding agents through the Atlassian MCP server.
 *
 * A tool call is an agent's call, by construction: the actor is "an agent, for" the person
 * the platform names. Nothing in the call can change that, and no tool can confirm an
 * answer, approve a place, record a deployment or heal a sore spot.
 */
import { parsePathList } from '../../core/paths';
import { renderForAgent } from '../../shared/agentText';
import type { Actor, AnswerKind, World } from '../../shared/domain';
import { ANSWER_KINDS } from '../../shared/domain';
import { SENTENCE } from '../../shared/words';
import { setClock } from '../clock';
import { sampleWorldFor } from '../sample/status';
import { giveAnswer } from '../services/answers';
import { readBoard } from '../services/board';
import { mayRead } from '../services/readers';
import { check } from '../services/check';
import { findSoreSpotOfIncident, reportFixFiles } from '../services/fixFiles';
import { readReview } from '../services/reviewView';
import { UserError } from '../services/workItems';
import { readSettings } from '../store/support/settings';
import {
  renderAnswered,
  renderFixFiles,
  renderPressure,
  renderUnfinished,
  renderWaiting,
} from './actionText';
import { requesterOf } from './requesters';
import { ensureReady } from './setup';

export interface ActionPayload {
  [input: string]: unknown;
  context?: { jira?: { issueKey?: string } };
}

interface ActionContext {
  principal?: { accountId?: string };
}

type Action = (payload: ActionPayload, actor: Actor) => Promise<string>;

/** An agent may be called where a person's own rights cannot be used. The app reads then. */
const READERS = ['user', 'app'] as const;

export const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Runs a tool, and never lets a failure look like a clear result. */
export function tool(action: Action) {
  return async (payload: ActionPayload, context: ActionContext): Promise<string> => {
    try {
      await ensureReady();
      await setClock();
      return await action(payload ?? {}, {
        kind: 'agent',
        accountId: context?.principal?.accountId,
      });
    } catch (error) {
      if (error instanceof UserError) return error.message;
      console.error('tool call failed', error instanceof Error ? error.message : error);
      return SENTENCE.couldNotCheck;
    }
  };
}

const workItemOf = (payload: ActionPayload): string | undefined =>
  text(payload.workItem) || payload.context?.jira?.issueKey || undefined;

export const checkChange = tool(async (payload, actor) => {
  const paths = parsePathList(text(payload.files));
  const workItemKey = workItemOf(payload);
  if (paths.length === 0 && !workItemKey)
    throw new UserError('Name the files you plan to change, or a work item.');
  const result = await check({
    actor,
    surface: 'tool',
    workItemKey,
    repository: text(payload.repository) || undefined,
    paths,
    readers: READERS,
  });
  return renderForAgent(result);
});

function answerKindOf(value: string): AnswerKind {
  const wanted = value.toLowerCase().replace(/[\s-]+/g, '_');
  const kind = ANSWER_KINDS.find((candidate) => candidate === wanted);
  if (!kind)
    throw new UserError(
      'Answer with one of: not affected, plan changed, waiting, or on the follow-up’s own work item, follow-up fix.',
    );
  return kind;
}

export const answerSoreSpot = tool(async (payload, actor) => {
  const workItemKey = workItemOf(payload);
  if (!workItemKey)
    throw new UserError('An answer belongs to a work item. Name the work item this change is for.');
  const answer = await giveAnswer({
    soreSpotId: text(payload.soreSpotId),
    workItemKey,
    kind: answerKindOf(text(payload.answer)),
    line: text(payload.reason),
    actor,
    by: await requesterOf(actor.accountId),
    surface: 'tool',
    readers: READERS,
  });
  return renderAnswered(answer, workItemKey);
});

/** "site" or "sample", as an agent names them; anything else leaves the choice to the board. */
const recordsOf = (value: unknown): World | undefined => {
  const named = text(value).toLowerCase();
  return named === 'site' || named === 'real' ? 'real' : named === 'sample' ? 'sample' : undefined;
};

export const listPressure = tool(async (payload) =>
  renderPressure(await readBoard(recordsOf(payload.records))),
);

export const listWaiting = tool(async (payload) => {
  const board = await readBoard(recordsOf(payload.records));
  const followUpKey = text(payload.followUp).toUpperCase();
  const items = followUpKey
    ? board.waiting.filter((item) => item.waitingFor.key === followUpKey)
    : board.waiting;
  return renderWaiting(items, board, followUpKey || undefined);
});

/** "What is still unfinished from this incident?" The story stays inside its audience. */
export const unfinishedFromIncident = tool(async (payload) => {
  const key = text(payload.incident).toUpperCase() || payload.context?.jira?.issueKey;
  if (!key) throw new UserError('Name the incident, by its key.');
  const found = await findSoreSpotOfIncident(key);
  // Whoever may not open the incident learns nothing, not even that a sore spot exists.
  const soreSpot = found && (await mayRead(found)) ? found : undefined;
  if (!soreSpot) return `No sore spot is recorded for ${key}. ${SENTENCE.notSafe}`;
  const review = await readReview(soreSpot.id, await readSettings());
  return renderUnfinished(review, await sampleWorldFor(review.world));
});

/** An agent that has the repository says which files the fix changed. The owner decides. */
export const reportFixChangedFiles = tool(async (payload, actor) => {
  const key = text(payload.incident).toUpperCase() || payload.context?.jira?.issueKey;
  if (!key) throw new UserError('Name the incident, by its key.');
  const result = await reportFixFiles({
    incidentKey: key,
    paths: parsePathList(text(payload.files)),
    repository: text(payload.repository) || undefined,
    actor,
    by: await requesterOf(actor.accountId),
  });
  return renderFixFiles(result, await sampleWorldFor(result.soreSpot.world));
});
