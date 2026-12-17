/** The words a new user meets by default: plain, and the same in Jira's field and on screen. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LABEL, PRESSURE_FIELD_NAME } from '../../src/shared/words';

const manifest = readFileSync(new URL('../../manifest.yml', import.meta.url), 'utf8');

describe('plain words by default', () => {
  it('names the count "times hit", in the Jira field and on screen alike', () => {
    expect(PRESSURE_FIELD_NAME.runInto).toBe('Sore Spot: times hit (30 days)');
    expect(manifest).toContain(`name: '${PRESSURE_FIELD_NAME.runInto}'`);
    expect(LABEL.runInto).toBe('Times hit');
  });

  it('offers outside agents no tool that is off by default', () => {
    for (const tool of ['take-hunt-brief', 'report-hunt', 'report-renamed-file'])
      expect(manifest).not.toContain(tool);
  });
});

/**
 * What a source file can put on a screen: its quoted strings that read as words (with a space,
 * and the code inside `${}` left out), and its lines of plain JSX text. Comments are skipped.
 */
function screenText(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const quoted = (code.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`[^`]*`/g) ?? [])
    .map((text) => text.replace(/\$\{[^}]*(?:\}|$)/g, ''))
    .filter((text) => text.includes(' '));
  const lines = code.split('\n').filter((line) => /^\s*[A-Z][^<>{}=;()]*$/.test(line));
  const inline = [...code.matchAll(/>([A-Z][^<>{}=;()]*)</g)].map((m) => m[1] ?? '');
  return [...quoted, ...lines, ...inline];
}

function filesUnder(dir: URL): URL[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? filesUnder(new URL(`${entry.name}/`, dir))
      : /\.tsx?$/.test(entry.name)
        ? [new URL(entry.name, dir)]
        : [],
  );
}

describe('one family of words on screen: sore spot, heal, follow-up', () => {
  it('says no cure, promise, receipt or debt in what a screen shows', () => {
    const src = new URL('../../src/', import.meta.url);
    const files = [
      ...filesUnder(new URL('frontend/', src)),
      ...readdirSync(new URL('shared/', src))
        .filter((name) => /^(words|.*Words)\.ts$/.test(name) && !name.startsWith('sampleWorld'))
        .map((name) => new URL(`shared/${name}`, src)),
    ];
    const found = files.flatMap((file) =>
      screenText(readFileSync(file, 'utf8'))
        .filter((text) => /\b(cures?|cured|promised?|promises|receipts?|debt)\b/i.test(text))
        .map((text) => `${file.pathname.split('/src/')[1]}: ${text}`),
    );
    expect(found).toEqual([]);
  });
});
