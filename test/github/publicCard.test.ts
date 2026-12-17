/**
 * A public repository's pull request comment: no incident story and no name, yet enough to act
 * on. The file that matched is already public in the repository, and the follow-up's key and
 * status say what the change waits for.
 */
import { describe, expect, it } from 'vitest';
import { answerLine } from '../../github/src/cards.mjs';
import { checkComment } from '../../github/src/comment.mjs';
import { toBridgeReply } from '../../src/shared/bridge/reply';
import { publicCardLines } from '../../src/shared/cardWords';
import type { CardView, CheckResult } from '../../src/shared/views/card';
import { ANSWER_WORD } from '../../src/shared/words';

const WITHHELD: CardView = {
  soreSpotId: 's1',
  state: 'open',
  form: 'restricted',
  world: 'real',
  sameCause: false,
  places: [],
  team: 'SRE',
  asked: 'answer',
  inPublic: {
    files: ['modules/varnish/manifests/instance.pp'],
    followUps: [
      { key: 'WMR-6', doneInJira: false },
      { key: 'WMR-14', doneInJira: true },
    ],
  },
};

const RESULT: CheckResult = {
  outcome: 'answer_needed',
  cards: [WITHHELD],
  moreCount: 0,
  rehearsal: false,
  matchedByPathOnly: false,
  workItem: { id: 'w', key: 'WMR-110', title: 'Raise thread_pool_max' },
};

const CONTEXT = { repository: 'wikimedia/puppet', sha: 'abcdef1234567890', fileCount: 1 };

describe('a public repository’s card', () => {
  it('says the file that matched and each follow-up’s status, in plain words', () => {
    expect(publicCardLines(WITHHELD.inPublic)).toEqual([
      'Matched: modules/varnish/manifests/instance.pp.',
      'Follow-up WMR-6: not yet in production.',
      'Follow-up WMR-14: done in Jira, not yet in production.',
    ]);
    expect(publicCardLines(undefined)).toEqual([]);
  });

  it('carries them to the comment, with the file in the block’s one line', () => {
    const [card] = toBridgeReply(RESULT, { publicRepository: true }).cards;
    const comment = checkComment(
      { ...toBridgeReply(RESULT, { publicRepository: true }), workItemLink: undefined },
      CONTEXT,
    );
    expect(card?.lines).toContain('Follow-up WMR-6: not yet in production.');
    expect(comment).toContain('Follow-up WMR-6: not yet in production.');
    expect(comment).toContain('Matched: modules/varnish/manifests/instance.pp.');
    expect(comment).toContain(
      '<summary>Sore spot: modules/varnish/manifests/instance.pp, details in Jira on WMR-110, ask SRE (answer needed)</summary>',
    );
  });

  it('still says no incident’s story and no person', () => {
    const comment = checkComment(
      { ...toBridgeReply(RESULT, { publicRepository: true }), workItemLink: undefined },
      CONTEXT,
    );
    expect(comment).not.toMatch(/What happened|Watch for|owner|Varnish redirected/);
  });

  it('uses the panel’s answer labels, “The follow-up’s fix” included', () => {
    for (const [kind, word] of Object.entries(ANSWER_WORD))
      expect(answerLine({ kind, line: 'why', unconfirmed: false })[0]).toContain(word);
  });
});
