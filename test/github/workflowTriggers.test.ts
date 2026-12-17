/**
 * The documented workflow checks again when the label "agent" is added or taken off, since the
 * label decides whether the check is an agent's.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readme = readFileSync('github/README.md', 'utf8');

describe('the documented check workflow', () => {
  it('runs on labeled and unlabeled pull requests', () => {
    const types = /pull_request:\n\s+types: \[([^\]]+)\]/.exec(readme)?.[1] ?? '';
    const listed = types.split(',').map((type) => type.trim());
    expect(listed).toEqual(expect.arrayContaining(['labeled', 'unlabeled', 'synchronize']));
  });
});
