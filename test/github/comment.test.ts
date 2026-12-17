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
import { withoutNames } from '../../github/src/cards.mjs';
import {
  NAMED_CARD,
  PUBLIC_CARD,
  PUBLIC_CARD_NO_ITEM,
  RESTRICTED_CARD,
  WIKIMEDIA_CARD,
} from './cardFixtures';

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
  it('leads with one fixed line: the verdict, the sore spots and the work item in Jira', () => {
    expect(comment.split('\n\n')[1]).toBe(
      '### Sore Spot: answer needed · 1 sore spot, not answered · [FERN-22](https://acme.atlassian.net/browse/FERN-22)',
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
    const answered = {
      ...HELD.cards[0]!,
      answer: { kind: 'not_affected', line: 'Only the default changes', unconfirmed: true },
    };
    const waiting = checkComment({ ...HELD, summary, cards: [answered] }, CONTEXT);
    expect(waiting.split('\n\n')[1]).toBe(
      '### Sore Spot: to confirm in Jira · 1 sore spot, answered Not affected · [FERN-22](https://acme.atlassian.net/browse/FERN-22)',
    );
    expect(waiting).not.toContain('an answer is needed');
    // The app's name is in the title once, not again in the line under it.
    expect(waiting.match(/Sore Spot: /g)).toHaveLength(1);
  });
  it('a check with no work item asks for one in the title or branch', () => {
    const named = checkComment({ ...HELD, workItemKey: undefined }, CONTEXT);
    expect(named.split('\n\n')[1]).toBe('### Sore Spot: held · no Jira work item named');
    expect(named).toContain('Name the Jira work item in the pull request title or branch');
    expect(named).not.toContain('How to answer');
  });
  it('a passing check shows the answer given, and no instructions', () => {
    const passing = checkComment(
      {
        ...HELD,
        outcome: 'note',
        passes: true,
        summary: 'Sore Spot: go ahead. Nothing more is asked of this change.',
        cards: [
          {
            ...HELD.cards[0]!,
            answer: { kind: 'waiting', line: 'Waits for FERN-12', unconfirmed: true },
          },
        ],
      },
      CONTEXT,
    );
    expect(passing.split('\n\n')[1]).toBe(
      '### Sore Spot: passes · 1 sore spot, answered Waiting · [FERN-22](https://acme.atlassian.net/browse/FERN-22)',
    );
    expect(passing).toContain(
      '**Answer given:** Waiting: “Waits for FERN-12” (not yet confirmed by a person)',
    );
    expect(passing).not.toContain('How to answer');
  });
  it('a note: passes, and says no answer is asked', () => {
    const note = checkComment(
      {
        ...HELD,
        outcome: 'note',
        passes: true,
        summary: 'Sore Spot: go ahead. Nothing more is asked of this change.',
        cards: [
          { ...HELD.cards[0]!, answerable: false },
          { ...HELD.cards[0]!, soreSpotId: 's2', answerable: false },
        ],
      },
      CONTEXT,
    );
    expect(note.split('\n\n')[1]).toBe(
      '### Sore Spot: passes · 2 sore spots, no answer asked · [FERN-22](https://acme.atlassian.net/browse/FERN-22)',
    );
  });
  it('held while waiting for a follow-up, naming it', () => {
    const held = checkComment(
      {
        ...HELD,
        outcome: 'waiting',
        summary:
          'Sore Spot: this change waits for FERN-12. It can merge once that ships, or its answer changes.',
      },
      CONTEXT,
    );
    expect(held.split('\n\n')[1]).toBe(
      '### Sore Spot: held · waits for FERN-12 to ship · [FERN-22](https://acme.atlassian.net/browse/FERN-22)',
    );
  });
  it('the follow-up’s own pull request passes and says so', () => {
    const cure = checkComment(
      {
        ...HELD,
        outcome: 'cure',
        passes: true,
        summary: 'Sore Spot: this is FERN-22, the follow-up that heals the sore spot.',
      },
      CONTEXT,
    );
    expect(cure.split('\n\n')[1]).toBe(
      '### Sore Spot: passes · this is the follow-up · [FERN-22](https://acme.atlassian.net/browse/FERN-22)',
    );
  });
  it('mixed answers: the count answered, never a word for each', () => {
    const mixed = checkComment(
      {
        ...HELD,
        cards: [
          { ...HELD.cards[0]!, answer: { kind: 'not_affected', line: 'x', unconfirmed: false } },
          { ...HELD.cards[0]!, soreSpotId: 's2' },
          { ...HELD.cards[0]!, soreSpotId: 's3' },
        ],
      },
      CONTEXT,
    );
    expect(mixed.split('\n\n')[1]).toBe(
      '### Sore Spot: answer needed · 3 sore spots, 2 not answered · [FERN-22](https://acme.atlassian.net/browse/FERN-22)',
    );
  });
  it('the footer names the files, the repository and the commit', () => {
    expect(comment).toContain('Checked 3 files of acme/app at abcdef1.');
  });
});

describe('checkComment: the result, how to answer, then one collapsed block a sore spot', () => {
  const comment = checkComment({ ...HELD, cards: [WIKIMEDIA_CARD, RESTRICTED_CARD] }, CONTEXT);
  it('reads in order: the result, how to answer, then the sore spots', () => {
    const result = comment.indexOf('### Sore Spot: answer needed');
    const answer = comment.indexOf('#### How to answer');
    const first = comment.indexOf('<details><summary>Sore spot 1:');
    const second = comment.indexOf('<details><summary>Sore spot 2:');
    expect(result).toBeGreaterThan(0);
    expect(answer).toBeGreaterThan(result);
    expect(first).toBeGreaterThan(answer);
    expect(second).toBeGreaterThan(first);
  });
  it('names each sore spot in one line: key, date, title and whether an answer is needed', () => {
    expect(comment).toContain(
      '<details><summary>Sore spot 1: WMR-4, 8 January 2020, Server errors in every data centre after a MediaWiki config change (answer needed)</summary>',
    );
    expect(comment).toContain(
      '<details><summary>Sore spot 2: a restricted incident (only some people may open it in Jira), ask Traffic</summary>',
    );
    expect(comment.match(/<\/details>/g)).toHaveLength(2);
  });
  it('keeps what happened and what to watch for inside the block', () => {
    const block = comment.slice(comment.indexOf('Sore spot 1:'), comment.indexOf('</details>'));
    expect(block).toContain('What happened: A MediaWiki config change made EventBus use TLS.');
    expect(block).toContain('Watch for: A crashed Varnish child');
    expect(block).toContain('Ask: SRE.');
  });
  it('merges the follow-ups still open into one short list, keeping every count', () => {
    expect(comment.match(/Still open/g)).toHaveLength(1);
    expect(comment).toContain(
      'Still open:\n- WMR-14 T242620: ats-tls is having issues when varnish-fe goes away (open 30 days, no owner, hit 8 times in the last 30 days, 0 tasks waiting)\n- WMR-11',
    );
    expect(comment).toContain(
      '(open 11 months, has an owner, hit 1 time in the last 30 days, 1 task waiting)',
    );
    expect(comment).toContain('WMR-15 Add an option (done in Jira, not yet deployed, no owner');
  });
  it('names no person: not an owner, not whoever accepted a risk', () => {
    expect(comment).not.toMatch(/Ada|Lovelace|Grace|Hopper/);
    expect(comment).toContain('Risk accepted: A person accepted the risk until 1 March 2027.');
  });
  it('a Sore Spot from before names were left out: the names are taken out here too', () => {
    const shown = checkComment({ ...HELD, cards: [NAMED_CARD] }, CONTEXT);
    expect(NAMED_CARD.lines.join(' ')).toContain('owner Ada Lovelace');
    expect(NAMED_CARD.lines.join(' ')).toContain('Grace Hopper accepted');
    expect(shown).not.toMatch(/Ada|Lovelace|Grace|Hopper/);
    expect(shown).toBe(checkComment({ ...HELD, cards: [WIKIMEDIA_CARD] }, CONTEXT));
    expect(withoutNames('Accepted: Lee Park accepted the risk until 1 May.')).toBe(
      'Accepted: A person accepted the risk until 1 May.',
    );
  });
  it('a line it does not know is shown as it came, as text', () => {
    const odd = {
      ...RESTRICTED_CARD,
      lines: ['Still open: something *new*', 'Proposed, not yet reviewed by its owner.'],
    };
    const shown = checkComment({ ...HELD, cards: [odd] }, CONTEXT);
    expect(shown).toContain('Still open:\n- something \\*new\\*');
    expect(shown).toContain('Proposed, not yet reviewed by its owner.');
  });
  it('the one line is HTML text: no tags, mentions or issue links', () => {
    const card = {
      ...RESTRICTED_CARD,
      lines: ['Sore spot: X-1, 1 May 2020. <img src=x> @ops #12 https://evil.test.'],
    };
    const shown = checkComment({ ...HELD, cards: [card] }, CONTEXT);
    expect(shown).toContain(
      '<summary>Sore spot: X-1, 1 May 2020, &lt;img src=x&gt; @​ops &#35;12 https://​evil.test</summary>',
    );
  });
  it('an answered sore spot says so in its line, and holds the answer', () => {
    const answer = {
      kind: 'not_affected',
      line: 'Comments only',
      unconfirmed: false,
      confirmedOn: '17 December 2026',
    };
    const shown = checkComment(
      { ...HELD, passes: true, cards: [{ ...WIKIMEDIA_CARD, answer }] },
      CONTEXT,
    );
    expect(shown).toContain('config change (answered: Not affected)</summary>');
    expect(shown).toMatch(
      /\*\*Answer given:\*\* Not affected: “Comments only” \(confirmed by a person in Jira, 17 December 2026\)\n\n<\/details>/,
    );
  });
});

describe('checkComment: waiting for a person to confirm', () => {
  const answer = { kind: 'not_affected', line: 'Comments only', unconfirmed: true };
  const AWAITING = {
    ...HELD,
    summary: 'Sore Spot: waiting for a person to confirm the answer in Jira, on FERN-22.',
    cards: [{ ...HELD.cards[0]!, answer }],
  };
  it('asks for a confirmation, and says to re-run the job when the check does not wait', () => {
    const shown = checkComment(AWAITING, CONTEXT);
    expect(shown).toContain('A person confirms the answer in Jira, on the Sore Spot panel of');
    expect(shown).toContain('Then re-run this job');
    expect(shown).toContain('(answered, waiting for a person to confirm)</summary>');
  });
  it('says the check waits, and passes by itself, when it waits', () => {
    const shown = checkComment(AWAITING, { ...CONTEXT, wait: { minutes: 10 } });
    expect(shown).toContain(
      'This check waits up to 10 minutes for the confirmation, and passes by itself once a person gives it. After that, re-run this job',
    );
    expect(shown).not.toContain('Then re-run this job');
  });
  it('says the wait ran out, and to re-run the job', () => {
    const shown = checkComment(AWAITING, { ...CONTEXT, wait: { minutes: 1, ranOut: true } });
    expect(shown).toContain(
      'This check waited 1 minute and no person confirmed. Once one does, re-run this job',
    );
  });
  it('an answer still needed is not waited for', () => {
    const shown = checkComment(HELD, { ...CONTEXT, wait: { minutes: 10 } });
    expect(shown).toContain('Then re-run this job');
    expect(shown).not.toContain('waits up to');
  });
});

describe('the rest', () => {
  it('a check that could not run says nothing was checked, and that it does not pass', () => {
    const comment = notCheckedComment('Sore Spot answered 500.', false, CONTEXT);
    expect(comment.startsWith(MARKER)).toBe(true);
    expect(comment).toContain(
      'Sore Spot answered 500. Nothing was checked in this pull request, so the check does not pass.',
    );
    // Nothing is shown, so there is nothing for the marker of what is shown in full to hold.
    expect(comment).not.toContain('sore-spot-full');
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

describe('the follow-up’s own pull request', () => {
  it('names the quick answer where its own card asks', () => {
    const body = checkComment(
      {
        kind: 'check',
        outcome: 'answer_needed',
        passes: false,
        summary: 'Sore Spot: an answer is needed.',
        workItemKey: 'WMR-6',
        cards: [{ soreSpotId: 's1', lines: ['Ask: Traffic.'], answerable: true, cure: true }],
      },
      { repository: 'wikimedia/puppet', sha: 'abcdef1234', fileCount: 1 },
    );
    expect(body).toContain('“The follow-up’s fix” is the quick answer');
  });
});

describe('checkComment on a public repository: the details stay in Jira, and it says why', () => {
  const comment = checkComment({ ...HELD, workItemLink: undefined, cards: [PUBLIC_CARD] }, CONTEXT);
  it('says the repository is public, not that the incident is restricted', () => {
    expect(comment).not.toContain('restricted');
    expect(comment).toContain('This repository is public, so each sore spot names only');
    expect(comment).toContain('Details are kept in Jira because this repository is public.');
  });
  it('names the work item to open, and whom to ask', () => {
    expect(comment).toContain(
      '<details><summary>Sore spot: details in Jira on FERN-22, ask SRE (answer needed)</summary>',
    );
    expect(comment).toContain('Open FERN-22 in Jira to read them.');
    expect(comment).toContain('Ask: SRE.');
  });
  it('lets no incident text cross: no key, title, story or follow-up', () => {
    expect(PUBLIC_CARD.lines).toEqual([
      'Details are kept in Jira because this repository is public.',
      'Open FERN-22 in Jira to read them.',
      'Ask: SRE.',
    ]);
    expect(comment).not.toMatch(/WMR-4|Server errors|EventBus|Varnish|WMR-14|Matched/);
  });
  it('without a work item, says only whom to ask', () => {
    expect(PUBLIC_CARD_NO_ITEM.lines).toEqual([
      'Details are kept in Jira because this repository is public.',
      'Ask: SRE.',
    ]);
    const shown = checkComment({ ...HELD, cards: [PUBLIC_CARD_NO_ITEM] }, CONTEXT);
    expect(shown).toContain(
      '<summary>Sore spot: details in Jira, ask SRE (answer needed)</summary>',
    );
  });
  it('a truly restricted incident in a private repository keeps its own words', () => {
    const shown = checkComment({ ...HELD, cards: [RESTRICTED_CARD] }, CONTEXT);
    expect(shown).toContain(
      'A restricted incident is one only some people may open in Jira, so its sore spot says only whom to ask.',
    );
    expect(shown).not.toContain('repository is public');
    expect(RESTRICTED_CARD.lines).toContain(
      'A restricted incident left an open sore spot on this code.',
    );
  });
});
