/**
 * The two screens' calls, each in its own function so that the card can never reach the
 * pairing calls. Identity and place always come from the platform's context.
 */
import Resolver from '@forge/resolver';
import type { ApiName, Payload, Reply, Result } from '../shared/api';
import { PlainError } from '../shared/api';
import { answerOnCard, readCard } from './card';
import type { PullRequestRef } from './pullRequest';
import type { Viewer } from './settings';
import { pair, readPairingView, unpair } from './settings';

interface Context {
  accountId?: string;
  workspaceId?: string;
  extension?: {
    repository?: { uuid?: string };
    pullRequest?: { id?: number };
    workspace?: { uuid?: string };
  };
}

type Handler<N extends ApiName> = (payload: Payload<N>, context: Context) => Promise<Result<N>>;

function workspaceOf(context: Context): string {
  const id = context.workspaceId ?? context.extension?.workspace?.uuid;
  if (!id) throw new PlainError('This page names no workspace.');
  return id;
}

const viewerOf = (context: Context): Viewer => ({
  workspaceId: workspaceOf(context),
  accountId: context.accountId,
});

function pullRequestOf(context: Context): PullRequestRef {
  const ref = {
    workspaceId: workspaceOf(context),
    repositoryId: context.extension?.repository?.uuid ?? '',
    pullRequestId: Number(context.extension?.pullRequest?.id),
  };
  if (!ref.repositoryId || !Number.isInteger(ref.pullRequestId))
    throw new PlainError('This card names no pull request.');
  return ref;
}

function define<N extends ApiName>(resolver: Resolver, name: N, handler: Handler<N>): void {
  resolver.define(name, async ({ payload, context }): Promise<Reply<Result<N>>> => {
    try {
      return { ok: true, data: await handler(payload as Payload<N>, context as Context) };
    } catch (error) {
      if (error instanceof PlainError) return { ok: false, message: error.message };
      console.error(`${name} failed`, error instanceof Error ? error.message : error);
      return { ok: false, message: 'Sore Spot could not do this. Try again.' };
    }
  });
}

const card = new Resolver();
define(card, 'getCard', (_payload, context) => readCard(pullRequestOf(context)));
define(card, 'answer', (payload, context) =>
  answerOnCard(pullRequestOf(context), payload, context.accountId),
);
export const cardResolver = card.getDefinitions();

const settings = new Resolver();
define(settings, 'getPairing', (_payload, context) => readPairingView(viewerOf(context)));
define(settings, 'savePairing', (payload, context) =>
  pair(viewerOf(context), payload.url, payload.secret),
);
define(settings, 'removePairing', (_payload, context) => unpair(viewerOf(context)));
export const settingsResolver = settings.getDefinitions();
