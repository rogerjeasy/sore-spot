/** The pull request comment: one, found by its marker, plain text from Jira, and how to answer. */
import { describe, expect, it } from 'vitest';
import {
  checkComment,
  jiraLink,
  MARKER,
  notCheckedComment,
  plain,
  worthAComment,
} from '../../github/src/comment.mjs';

const CONTEXT = { repository: 'acme/app', sha: 'abcdef1234567890', fileCount: 3 };

const HELD = {
  kind: 'check' as const,
  outcome: 'answer_needed' as const,
  passes: false,
  summary:
    'Sore Spot: this change touches 1 sore spot and an answer is needed. Answer on the Sore Spot card of this pull request.',
  cards: [
    {
      soreSpotId: 's1',
      lines: ['FERN-12: Payouts ran twice <b>@ops</b>', 'Watch for: [a link](https://evil.test)'],
      answerable: true,
    },
  ],
  workItemKey: 'FERN-22',
  workItemLink: 'https://acme.atlassian.net/browse/FERN-22',
};

describe('checkComment', () => {
  const comment = checkComment(HELD, CONTEXT);
  it('starts with the hidden marker, so the next run finds and updates it', () => {
    expect(comment.startsWith(MARKER)).toBe(true);
  });
  it('says it does not pass, and where to answer, not a Bitbucket card', () => {
    expect(comment).toContain('### Sore Spot: does not pass yet');
    expect(comment).toContain(
      'Sore Spot: this change touches 1 sore spot and an answer is needed. Answer in Jira, on the Sore Spot panel of FERN-22.',
    );
    expect(comment).not.toContain('card of this pull request');
  });
  it('shows the card as plain text', () => {
    expect(comment).toContain('FERN-12: Payouts ran twice \\<b\\>@​ops\\</b\\>');
    expect(comment).not.toContain('[a link](https://evil.test)');
  });
  it('says how to answer: in Jira, on the work item, then re-run the job', () => {
    expect(comment).toContain(
      'Answer in Jira, on the Sore Spot panel of [FERN-22](https://acme.atlassian.net/browse/FERN-22)',
    );
    expect(comment).toContain('Then re-run this job');
    expect(comment).toContain('Re-running this job checks again.');
  });
  it('a change waiting only for a person to confirm says that, not that an answer is needed', () => {
    const summary = 'Sore Spot: waiting for a person to confirm the answer in Jira, on FERN-22.';
    const waiting = checkComment({ ...HELD, summary }, CONTEXT);
    expect(waiting).toContain(summary);
    expect(waiting).not.toContain('an answer is needed');
  });
  it('a check with no work item asks for one in the title or branch', () => {
    const named = checkComment({ ...HELD, workItemKey: undefined }, CONTEXT);
    expect(named).toContain('Name the Jira work item in the pull request title or branch');
    expect(named).not.toContain('How to answer');
  });
  it('a passing check shows the answer given, and no instructions', () => {
    const passing = checkComment(
      {
        ...HELD,
        outcome: 'note',
        passes: true,
        cards: [
          {
            ...HELD.cards[0]!,
            answer: { kind: 'waiting', line: 'Waits for FERN-12', unconfirmed: true },
          },
        ],
      },
      CONTEXT,
    );
    expect(passing).toContain('### Sore Spot: passes');
    expect(passing).toContain(
      '**Answer given:** Waiting: “Waits for FERN-12” (not yet confirmed by a person)',
    );
    expect(passing).not.toContain('How to answer');
  });
  it('the footer names the files, the repository and the commit', () => {
    expect(comment).toContain('Checked 3 files of acme/app at abcdef1.');
  });
});

describe('the rest', () => {
  it('a check that could not run says nothing was checked, and that it does not pass', () => {
    const comment = notCheckedComment('Sore Spot answered 500.', false, CONTEXT);
    expect(comment.startsWith(MARKER)).toBe(true);
    expect(comment).toContain(
      'Sore Spot answered 500. Nothing was checked in this pull request, so the check does not pass.',
    );
  });
  it('with fail-open, it says the check passes, and why', () => {
    expect(notCheckedComment('Sore Spot could not be reached.', true, CONTEXT)).toContain(
      'Nothing was checked in this pull request, and the check passes because this workflow sets fail-open.',
    );
  });
  it('a clean check writes no comment of its own', () => {
    expect(worthAComment({ ...HELD, outcome: 'nothing', passes: true, cards: [] })).toBe(false);
    expect(worthAComment(HELD)).toBe(true);
  });
  it('plain text: no markup, no links, no images, no mentions, one line', () => {
    expect(plain('a *b* `c` @d\n[e](f) ![i](j) &amp;')).toBe(
      'a \\*b\\* \\`c\\` @​d \\[e\\]\\(f\\) \\!\\[i\\]\\(j\\) \\&amp;',
    );
  });
  it('plain text: a bare address is not turned into a link', () => {
    expect(plain('see https://evil.test and www.evil.test')).toBe(
      'see https://​evil.test and www​.evil.test',
    );
  });
  it.each([
    [
      'a Jira site',
      'https://acme.atlassian.net/browse/FERN-22',
      'https://acme.atlassian.net/browse/FERN-22',
    ],
    [
      'a Jira site, with more on the address',
      'https://acme.atlassian.net/browse/FERN-22?x=1#y',
      'https://acme.atlassian.net/browse/FERN-22',
    ],
    ['plain http', 'http://acme.atlassian.net/browse/FERN-22', undefined],
    ['another host', 'https://evil.test/browse/FERN-22', undefined],
    ['a host that only starts like Jira', 'https://acme.atlassian.net.evil.test/x', undefined],
    ['a script', 'javascript:alert(1)', undefined],
    ['no link', undefined, undefined],
  ])('the work item link from %s', (_label, link, shown) => {
    expect(jiraLink(link, 'FERN-22')).toBe(shown);
  });
  it('a key that is not a key gets no link, and is shown as text', () => {
    expect(jiraLink('https://acme.atlassian.net/browse/x', 'FERN-22](https://evil.test)')).toBe(
      undefined,
    );
    const comment = checkComment(
      { ...HELD, workItemKey: 'X](https://evil.test)', workItemLink: 'https://evil.test' },
      CONTEXT,
    );
    expect(comment).not.toContain('](https://evil.test)');
    expect(comment).toContain('X\\]\\(https://​evil.test\\)');
  });
  it('an answer kind it does not know is shown as text', () => {
    const answer = { kind: '[x](https://evil.test)', line: 'l', unconfirmed: false };
    const comment = checkComment(
      { ...HELD, passes: true, cards: [{ ...HELD.cards[0]!, answer }] },
      CONTEXT,
    );
    expect(comment).toContain('**Answer given:** \\[x\\]\\(https://​evil.test\\)');
  });
  it('a confirmed answer says a person confirmed it in Jira, and when, but never who', () => {
    const answer = {
      kind: 'not_affected',
      line: 'Comments only',
      unconfirmed: false,
      confirmedOn: '17 December 2026',
    };
    const comment = checkComment(
      { ...HELD, passes: true, cards: [{ ...HELD.cards[0]!, answer }] },
      CONTEXT,
    );
    expect(comment).toContain('(confirmed by a person in Jira, 17 December 2026)');
    expect(comment).not.toContain('not yet confirmed');
  });
});
