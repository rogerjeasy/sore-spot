/**
 * A large pull request, checked whole: its paths go in batches of 500, and the replies are put
 * back together, the worst result winning. The Action (github/src/batches.mjs) and the
 * Bitbucket app (src/shared/bridge/batches.ts) follow the same rule; these tests run both.
 */
import { describe, expect, it } from 'vitest';
import * as action from '../../github/src/batches.mjs';
import * as shared from '../../src/shared/bridge/batches';
import type { BridgeCheckReply } from '../../src/shared/bridge/protocol';

const reply = (change: Partial<BridgeCheckReply>): BridgeCheckReply => ({
  kind: 'check',
  outcome: 'nothing',
  passes: true,
  summary: 'Sore Spot: nothing here.',
  cards: [],
  workItemKey: 'FERN-22',
  ...change,
});

const card = (id: string, matched: string) => ({
  soreSpotId: id,
  lines: [`Matched: the file ${matched}.`, `Sore spot: ${id}, 1 May 2020. Title.`],
  answerable: true,
});

const NOTHING = reply({});
const NOTE = reply({
  outcome: 'note',
  summary: 'Sore Spot: go ahead.',
  cards: [card('A', 'a.ts')],
});
const NEEDED = reply({
  outcome: 'answer_needed',
  passes: false,
  summary: 'Sore Spot: this change touches 1 sore spot and an answer is needed.',
  cards: [card('B', 'f600.ts')],
});
const CONFIRM = reply({
  outcome: 'answer_needed',
  passes: false,
  summary: 'Sore Spot: waiting for a person to confirm the answer in Jira, on FERN-22.',
  cards: [card('C', 'c.ts')],
});
const WAITING = reply({
  outcome: 'waiting',
  passes: false,
  summary: 'Sore Spot: this change waits for FERN-12.',
});
const HANDS_OFF = reply({
  outcome: 'hands_off',
  passes: false,
  summary: 'Sore Spot: only a person may change this code.',
});

describe.each([
  ['the Action', action],
  ['the Bitbucket app', shared],
])('%s: batches', (_name, rule) => {
  it('a sore spot at path 600 is found: it does not pass', () => {
    const combined = rule.combineCheckReplies([NOTHING, NEEDED]);
    expect(combined.passes).toBe(false);
    expect(combined.outcome).toBe('answer_needed');
    expect(combined.cards.map((each) => each.soreSpotId)).toEqual(['B']);
  });
  it('every card, and the worst result wins, whatever the order', () => {
    const order = [NOTE, NEEDED, NOTHING, WAITING];
    expect(rule.combineCheckReplies(order).outcome).toBe('waiting');
    expect(rule.combineCheckReplies([...order].reverse()).outcome).toBe('waiting');
    expect(rule.combineCheckReplies([NEEDED, HANDS_OFF]).outcome).toBe('hands_off');
    expect(rule.combineCheckReplies(order).cards.map((each) => each.soreSpotId)).toEqual([
      'A',
      'B',
    ]);
  });
  it('an answer still needed outweighs one waiting only for a confirmation, and recounts', () => {
    const combined = rule.combineCheckReplies([CONFIRM, NEEDED]);
    expect(combined.summary).toBe(
      'Sore Spot: this change touches 2 sore spots and an answer is needed.',
    );
    expect(rule.combineCheckReplies([NOTE, CONFIRM]).summary).toMatch(
      /waiting for a person to confirm/,
    );
  });
  it('passes only when every batch passes', () => {
    expect(rule.combineCheckReplies([NOTHING, NOTE]).passes).toBe(true);
    expect(rule.combineCheckReplies([NOTHING, NOTE]).outcome).toBe('note');
  });
  it('a sore spot met in two batches is one card, naming both places', () => {
    const again = reply({ outcome: 'note', cards: [card('A', 'z.ts')] });
    const [only] = rule.combineCheckReplies([NOTE, again]).cards;
    expect(only?.lines[0]).toBe('Matched: the file a.ts · the file z.ts.');
  });
  it('a single reply is kept as it came', () => {
    expect(rule.combineCheckReplies([NEEDED])).toBe(NEEDED);
  });
  it('splits paths 500 a batch, and sends each rename once', () => {
    const paths = Array.from({ length: 1001 }, (_, index) => `f${index}`);
    const renames = [{ from: 'f0', to: 'f1' }];
    const batches = rule.pathBatches(paths, renames);
    expect(batches.map((batch) => batch.paths.length)).toEqual([500, 500, 1]);
    expect(batches.map((batch) => batch.renames.length)).toEqual([1, 0, 0]);
    expect(rule.pathBatches([], [])).toEqual([{ paths: [], renames: [] }]);
  });
});
