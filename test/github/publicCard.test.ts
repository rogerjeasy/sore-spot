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
      'Follow-ups not yet in production: WMR-6, WMR-14 (done in Jira).',
    ]);
    expect(publicCardLines(undefined)).toEqual([]);
  });

  it('folds the follow-ups into one line, however many there are', () => {
    const many = ['WMR-14', 'WMR-11', 'WMR-10', 'WMR-15'].map((key) => ({
      key,
      doneInJira: false,
    }));
    expect(publicCardLines({ files: [], followUps: many })).toEqual([
      'Follow-ups not yet in production: WMR-14, WMR-11, WMR-10, WMR-15.',
    ]);
    expect(publicCardLines({ files: [], followUps: [many[0]!] })).toEqual([
      'Follow-up not yet in production: WMR-14.',
    ]);
  });

  it('carries them to the comment, with the file in the block’s one line', () => {
    const [card] = toBridgeReply(RESULT, { publicRepository: true }).cards;
    const comment = checkComment(
      { ...toBridgeReply(RESULT, { publicRepository: true }), workItemLink: undefined },
      CONTEXT,
    );
    expect(card?.lines).toContain(
      'Follow-ups not yet in production: WMR-6, WMR-14 (done in Jira).',
    );
    // Shown as text: the brackets are escaped, and render as brackets.
    expect(comment).toContain(
      'Follow-ups not yet in production: WMR-6, WMR-14 \\(done in Jira\\).',
    );
    expect(comment.match(/not yet in production/g)).toHaveLength(1);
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
