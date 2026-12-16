/** The pull request comment: one, found by its marker, plain text from Jira, and how to answer. */
import { describe, expect, it } from 'vitest';
import {
  checkComment,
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
  it('a check that could not run passes and says why', () => {
    const comment = notCheckedComment('Sore Spot answered 500.', CONTEXT);
    expect(comment.startsWith(MARKER)).toBe(true);
    expect(comment).toContain('Sore Spot answered 500. This pull request was not checked');
  });
  it('a clean check writes no comment of its own', () => {
    expect(worthAComment({ ...HELD, outcome: 'nothing', passes: true, cards: [] })).toBe(false);
    expect(worthAComment(HELD)).toBe(true);
  });
  it('plain text: no markup, no links, no mentions, one line', () => {
    expect(plain('a *b* `c` @d\n[e](f)')).toBe('a \\*b\\* \\`c\\` @​d \\[e\\](f)');
  });
});
