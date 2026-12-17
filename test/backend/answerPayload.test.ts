/**
 * A person answers on a screen for the card they see: the screen's payload names the answer,
 * never the pull request it binds to, nor the files a code host listed. Those come only from
 * the bridge, or from the pull request whose check waits, read on the server.
 */
import { describe, expect, it } from 'vitest';
import { answerFromScreen } from '../../src/backend/surfaces/answerPayload';

describe('an answer from a screen', () => {
  it('keeps only what a card sends, and leaves out the pull request and the files', () => {
    const payload = {
      soreSpotId: 's1',
      workItemKey: 'OPS-1',
      kind: 'not_affected',
      line: 'docs only',
      followUpId: 'f1',
      covers: ['e1'],
      pullRequest: 'acme/app#99',
      changePlaces: { repository: 'acme/app', paths: [] },
      actor: { kind: 'person', accountId: 'someone-else' },
      surface: 'pull_request',
    };
    expect(answerFromScreen(payload as never)).toEqual({
      soreSpotId: 's1',
      workItemKey: 'OPS-1',
      kind: 'not_affected',
      line: 'docs only',
      followUpId: 'f1',
      covers: ['e1'],
      // Always an object: a screen that sent none is refused where a head waits.
      seen: [],
    });
  });
  it('keeps the pull request a person chose, only as text, for the server to look up', () => {
    const payload = { soreSpotId: 's1', workItemKey: 'OPS-1', kind: 'waiting', line: 'x' };
    const read = { ...payload, seen: [] };
    expect(answerFromScreen({ ...payload, forPullRequest: 'acme/app#12' } as never)).toEqual({
      ...read,
      forPullRequest: 'acme/app#12',
    });
    expect(answerFromScreen({ ...payload, forPullRequest: 12 } as never)).toEqual(read);
    expect(answerFromScreen({ ...payload, forPullRequest: '' } as never)).toEqual(read);
  });
  it('leaves out what is not given', () => {
    const payload = { soreSpotId: 's1', workItemKey: 'OPS-1', kind: 'waiting', line: 'x' };
    expect(answerFromScreen(payload as never)).toEqual({ ...payload, seen: [] });
  });
  it('keeps the tokens of the head commits the screen showed, and nothing else', () => {
    const payload = { soreSpotId: 's1', workItemKey: 'OPS-1', kind: 'waiting', line: 'x' };
    const token = 'ab'.repeat(16);
    expect(answerFromScreen({ ...payload, seen: [token, 'acme/app#12'] } as never)).toMatchObject({
      seen: [token],
    });
  });
});
