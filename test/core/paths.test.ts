import { describe, expect, it } from 'vitest';
import {
  createSilentFileTest,
  isPlainPath,
  normalizePath,
  normalizeRepository,
  parsePathList,
  serviceKey,
} from '../../src/core/paths';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';

describe('normalizeRepository: one repository has one identity however it is spelled', () => {
  const sameAsAcmeApi = [
    'acme/api',
    'ACME/Api',
    'acme/api/',
    'acme/api.git',
    'https://bitbucket.org/acme/api.git',
    'https://bitbucket.org/acme/api',
    'https://user@bitbucket.org/acme/api.git',
    'git@bitbucket.org:acme/api.git',
    'ssh://git@bitbucket.org/acme/api.git',
    'bitbucket.org/acme/api',
    'https://github.com/acme/api',
    'git@github.com:acme/api.git',
    'gitlab.com/acme/api',
    'https://git.acme.internal/acme/api.git',
    'ssh://git@git.acme.internal:7999/acme/api.git',
    '  https://bitbucket.org/acme/api  ',
  ];
  it.each(sameAsAcmeApi)('%s is acme/api', (address) => {
    expect(normalizeRepository(address)).toBe('acme/api');
  });

  it.each([
    ['gitlab.com/group/sub/api', 'group/sub/api'],
    ['https://gitlab.com/group/sub/api.git', 'group/sub/api'],
    // Two segments only: the first is the owner, even with a dot in it.
    ['my.team/api', 'my.team/api'],
    ['acme/api.v2', 'acme/api.v2'],
  ])('%s is %s', (address, identity) => {
    expect(normalizeRepository(address)).toBe(identity);
  });

  it.each([undefined, '', '   '])('%j names no repository', (address) => {
    expect(normalizeRepository(address)).toBeUndefined();
  });

  it('keeps different owners apart', () => {
    expect(normalizeRepository('bitbucket.org/acme/api')).not.toBe(
      normalizeRepository('bitbucket.org/other/api'),
    );
  });
});

describe('normalizePath', () => {
  it.each([
    ['src/a.ts', 'src/a.ts'],
    ['./src/a.ts', 'src/a.ts'],
    ['././src/a.ts', 'src/a.ts'],
    ['/src/a.ts', 'src/a.ts'],
    ['src\\win\\a.ts', 'src/win/a.ts'],
    ['src//double///a.ts', 'src/double/a.ts'],
    ['  src/a.ts  ', 'src/a.ts'],
    // Paths are exact: case is kept.
    ['Src/A.ts', 'Src/A.ts'],
    // One spelling per name: e + combining accent is the same file as é.
    ['café.ts', 'café.ts'],
  ])('%j becomes %j', (input, expected) => {
    expect(normalizePath(input)).toBe(expected);
  });
});

describe('isPlainPath', () => {
  it.each([
    ['a plain path', 'src/a.ts', true],
    ['$, # and %', 'src/$money/#tag%20.ts', true],
    ['letters outside ASCII', 'docs/résumé.md', true],
    ['nothing', '', false],
    ['only spaces', '   ', false],
    ['401 characters', 'a'.repeat(401), false],
    ['400 characters', 'a'.repeat(400), true],
    ['a bidi override', 'src/a\u202Egnp.ts', false],
    ['a zero-width space', 'src/\u200Bzero.ts', false],
    ['a line break', 'src/line\nbreak.ts', false],
    ['a line separator', 'src/line\u2028sep.ts', false],
  ])('%s: plain is %s', (_label, path, plain) => {
    expect(isPlainPath(path)).toBe(plain);
  });
});

describe('parsePathList', () => {
  it('splits on lines and commas, normalises, drops blanks and duplicates', () => {
    expect(parsePathList('./a.ts, b.ts\n\n/a.ts,c.ts')).toEqual(['a.ts', 'b.ts', 'c.ts']);
  });
  it('is empty for no text', () => {
    expect(parsePathList(undefined)).toEqual([]);
    expect(parsePathList('')).toEqual([]);
  });
  it('stops at the limit', () => {
    expect(parsePathList('a,b,c,d', 2)).toEqual(['a', 'b']);
  });
});

describe('serviceKey', () => {
  it.each([
    ['Payments', 'payments'],
    ['  Payments  API ', 'payments api'],
    ['PAYMENTS\tAPI', 'payments api'],
  ])('%j is %j', (name, key) => {
    expect(serviceKey(name)).toBe(key);
  });
});

describe('createSilentFileTest: globs', () => {
  const cases: Array<[string, string, boolean]> = [
    ['**/package-lock.json', 'package-lock.json', true],
    ['**/package-lock.json', 'a/package-lock.json', true],
    ['**/package-lock.json', 'a/b/package-lock.json', true],
    ['**/package-lock.json', 'a/b/c/d/package-lock.json', true],
    ['**/package-lock.json', 'a/package-lock.jsonx', false],
    ['**/package-lock.json', 'a/package-lockXjson', false],
    ['**/dist/**', 'dist/x.js', true],
    ['**/dist/**', 'a/dist/x.js', true],
    ['**/dist/**', 'a/dist/x/y.js', true],
    ['**/dist/**', 'a/b/dist/x/y/z.js', true],
    ['**/dist/**', 'a/distant/x.js', false],
    ['**/dist/**', 'a/mydist/x.js', false],
    ['**/*.min.js', 'a/b/c/app.min.js', true],
    ['**/*.min.js', 'app.min.js', true],
    ['**/*.min.js', 'a/app.js', false],
    ['**/*.generated.*', 'deep/er/api.generated.ts', true],
    ['**/__snapshots__/**', 'src/x/__snapshots__/a.snap', true],
    ['*.lock', 'yarn.lock', true],
    ['*.lock', 'a/yarn.lock', false],
    ['src/*.ts', 'src/a.ts', true],
    ['src/*.ts', 'src/deep/a.ts', false],
    ['src/**/*.ts', 'src/a.ts', true],
    ['src/**/*.ts', 'src/deep/er/a.ts', true],
    ['src/**', 'src/deep/er/a.ts', true],
    ['file?.txt', 'file1.txt', true],
    ['file?.txt', 'file12.txt', false],
    ['file?.txt', 'file/.txt', false],
    ['a+b(c).txt', 'a+b(c).txt', true],
    ['a+b(c).txt', 'aab(c).txt', false],
    ['$weird^[x].md', '$weird^[x].md', true],
  ];
  it.each(cases)('%s against %s is %s', (glob, path, silent) => {
    expect(createSilentFileTest([glob])(path)).toBe(silent);
  });

  it('is never silent with no patterns', () => {
    expect(createSilentFileTest([])('package-lock.json')).toBe(false);
  });

  it.each([
    'web/package-lock.json',
    'services/billing/web/package-lock.json',
    'services/billing/web/dist/bundle.js',
    'services/billing/go.sum',
  ])('the default rules silence %s', (path) => {
    expect(createSilentFileTest(DEFAULT_SETTINGS.silentFiles)(path)).toBe(true);
  });
});
