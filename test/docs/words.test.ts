/** The "Words" section of docs/features.md and Start here's list are the same six words. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WORDS_USED } from '../../src/shared/wordsUsed';

const features = readFileSync(new URL('../../docs/features.md', import.meta.url), 'utf8');

describe('the words used', () => {
  it('are at most six, and docs/features.md lists the same ones', () => {
    expect(WORDS_USED.words.length).toBeLessThanOrEqual(6);
    const section = features.split('## Words')[1]?.split('\n## ')[0] ?? '';
    const listed = [...section.matchAll(/^- \*\*(.+?)\*\*/gm)].map((match) => match[1]);
    expect(listed).toEqual(WORDS_USED.words.map((each) => each.word));
  });
});
