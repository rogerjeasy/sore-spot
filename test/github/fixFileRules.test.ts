/**
 * The files a fix's history never proposes: the ones the whole repository shares. Read by the
 * GitHub Action in mode backfill and by Sore Spot for merged pull requests and past commits.
 */
import { describe, expect, it } from 'vitest';
import {
  FILES_PER_KEY,
  globToRegExp,
  isRepositoryWide,
  REPOSITORY_WIDE,
  UMBRELLA_COMMITS,
} from '../../github/src/fixFileRules.mjs';

describe('files the whole repository shares', () => {
  it.each([
    // Seen in a live run on operations/puppet, for an umbrella task.
    'CONTRIBUTORS',
    '.rubocop.yml',
    'rake_modules/tasks/spdx.rb',
    // The project's papers, at the root, whatever their case or extension.
    'AUTHORS.txt',
    'LICENSE',
    'Licence.md',
    'CHANGELOG.md',
    'Changelog.rst',
    'README.md',
    'readme',
    // Lock files, anywhere.
    'package-lock.json',
    'frontend/yarn.lock',
    'Gemfile.lock',
    'services/api/poetry.lock',
    'go.sum',
    'Cargo.lock',
    'pnpm-lock.yaml',
    // Lint and format settings, anywhere.
    '.eslintrc.json',
    'web/.prettierrc',
    '.editorconfig',
    '.pre-commit-config.yaml',
    'tox.ini',
    'setup.cfg',
    'modules/x/.rubocop.yml',
    '.gitignore',
    // Continuous integration.
    '.github/workflows/ci.yml',
    '.gitlab-ci.yml',
    'Jenkinsfile',
    'ci/Jenkinsfile',
    '.travis.yml',
    '.pipeline/blubber.yaml',
    // A leading "./" changes nothing.
    './CONTRIBUTORS',
  ])('%s says nothing about where an incident sits', (path) => {
    expect(isRepositoryWide(path)).toBe(true);
  });

  it.each([
    'modules/varnish/manifests/instance.pp',
    'modules/varnish/templates/wikimedia-frontend.vcl.erb',
    'jobs/payouts.py',
    // A component's own README, or papers below the root, are its own.
    'docs/README.md',
    'modules/gerrit/LICENSE',
    // A folder that only looks like one of them.
    'src/github/client.ts',
    'modules/rake_modules_helper/init.pp',
    'tools/lint.py',
    'package.json',
    'Gemfile',
    'Rakefile',
  ])('%s is kept', (path) => {
    expect(isRepositoryWide(path)).toBe(false);
  });

  it('anchors "/" at the root, lets a bare name match in any folder, and ignores case', () => {
    expect(globToRegExp('/README*').test('docs/README.md')).toBe(false);
    expect(globToRegExp('.rubocop.yml').test('a/b/.rubocop.yml')).toBe(true);
    expect(globToRegExp('/.github/**').test('.GitHub/workflows/x.yml')).toBe(true);
    expect(globToRegExp('*.lock').test('a/Gemfile.lock')).toBe(true);
    expect(globToRegExp('*.lock').test('a/lock.rb')).toBe(false);
  });

  it('keeps every glob in one of five plain groups', () => {
    expect(Object.keys(REPOSITORY_WIDE)).toEqual([
      'papers',
      'lockFiles',
      'lintAndFormat',
      'ci',
      'tooling',
    ]);
    for (const globs of Object.values(REPOSITORY_WIDE)) expect(globs.length).toBeGreaterThan(0);
  });

  it('a key past 50 commits is an umbrella, and a key proposes at most 10 files', () => {
    expect(UMBRELLA_COMMITS).toBe(50);
    expect(FILES_PER_KEY).toBe(10);
  });
});
