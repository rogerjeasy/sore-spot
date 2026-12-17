// @ts-check
/**
 * Which files a fix's history may propose, in one place for both sides: the GitHub Action
 * reads it in mode backfill, and Sore Spot reads it when a merged pull request or past commits
 * propose files on the server. Plain JavaScript, so Node runs it as it is and the Jira app's
 * bundler takes it too; its types are in fixFileRules.d.mts.
 *
 * A commit that fixes an incident often touches files the whole repository shares: a lock
 * file, a lint config, the CI workflow, the list of contributors. They change for every kind of
 * work, so they say nothing about where an incident sits, and a sore spot on them would warn
 * every change. They are never proposed. A person who knows better (an incident in the CI
 * pipeline itself) adds the file at review, and an agent that names a file is taken at its
 * word: the rules here apply only to files read from history.
 */

/**
 * Files that belong to the whole repository, as globs. A glob without a slash matches a file's
 * name in any folder; one that starts with "/" is anchored at the repository's root. "*" stays
 * inside a name, "**" crosses folders. Case does not matter: Changelog.md is CHANGELOG.md.
 */
export const REPOSITORY_WIDE = Object.freeze({
  /** The project's own papers, at the root: who wrote it, its licence, what changed. */
  papers: [
    '/CONTRIBUTORS*',
    '/AUTHORS*',
    '/LICENSE*',
    '/LICENCE*',
    '/COPYING*',
    '/NOTICE*',
    '/CHANGELOG*',
    '/CHANGES*',
    '/HISTORY*',
    '/RELEASE-NOTES*',
    '/RELEASE_NOTES*',
    '/README*',
    '/CONTRIBUTING*',
    '/CODE_OF_CONDUCT*',
    '/CODEOWNERS',
    '.mailmap',
  ],
  /** Lock files, wherever they are: written by a tool, changed by every upgrade. */
  lockFiles: [
    '*.lock',
    'package-lock.json',
    'npm-shrinkwrap.json',
    'pnpm-lock.yaml',
    'bun.lockb',
    'packages.lock.json',
    'go.sum',
    '.terraform.lock.hcl',
  ],
  /** Lint and format settings: they change when a rule does, for every file at once. */
  lintAndFormat: [
    '.rubocop.yml',
    '.rubocop_todo.yml',
    '.eslintrc*',
    'eslint.config.*',
    '.eslintignore',
    '.prettierrc*',
    'prettier.config.*',
    '.prettierignore',
    '.editorconfig',
    '.pre-commit-config.yaml',
    '.stylelintrc*',
    'stylelint.config.*',
    '.flake8',
    '.pylintrc',
    'pylintrc',
    'tox.ini',
    'setup.cfg',
    'mypy.ini',
    'ruff.toml',
    '.ruff.toml',
    '.isort.cfg',
    '.golangci.yml',
    '.golangci.yaml',
    '.clang-format',
    '.clang-tidy',
    '.markdownlint*',
    '.yamllint*',
    '.jshintrc',
    '.jscsrc',
    '.phpcs.xml*',
    'phpcs.xml*',
    '.puppet-lint.rc',
    '.shellcheckrc',
    '.codespellrc',
    '.gitignore',
    '.gitattributes',
    '.gitmodules',
    '.gitreview',
  ],
  /** Continuous integration: how the repository is built and tested, not what it runs. */
  ci: [
    '/.github/**',
    '/.gitlab/**',
    '/.gitlab-ci.yml',
    '/.circleci/**',
    '/.buildkite/**',
    '/.pipeline/**',
    '/zuul.d/**',
    'Jenkinsfile',
    '.travis.yml',
    '.drone.yml',
    '.zuul.yaml',
    'azure-pipelines.yml',
    'bitbucket-pipelines.yml',
  ],
  /**
   * Tooling folders at the root. rake_modules holds operations/puppet's Rake tasks (its spdx
   * check, its linters), which a fix's commit often updates in passing.
   */
  tooling: ['/rake_modules/**', '/.husky/**', '/.vscode/**', '/.idea/**', '/.devcontainer/**'],
});

/**
 * A key named by more commits than this is an umbrella: a tracking task or an epic that many
 * changes mention in passing, not one fix. A fix and its follow-up are rarely more than a few
 * dozen commits, even when reverted and redone; past 50, the files are the repository's churn
 * over the period (Wikimedia's T349619 had 595 commits). Nothing is proposed for it.
 */
export const UMBRELLA_COMMITS = 50;

/**
 * A key proposes at most this many files, the ones its commits changed most often. A fix that
 * touched more is better named by a person at review: ten is enough to say where it sits, and
 * few enough for an owner to read before approving.
 */
export const FILES_PER_KEY = 10;

/**
 * A glob as a regular expression, by the rules above.
 * @param {string} glob
 * @returns {RegExp}
 */
export function globToRegExp(glob) {
  const rooted = glob.startsWith('/');
  const body = rooted ? glob.slice(1) : glob;
  let pattern = '';
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index] ?? '';
    if (body.startsWith('**', index)) {
      pattern += '.*';
      index += 1;
    } else if (char === '*') pattern += '[^/]*';
    else if (char === '?') pattern += '[^/]';
    else pattern += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  const anywhere = !rooted && !body.includes('/');
  return new RegExp(`^${anywhere ? '(?:.*/)?' : ''}${pattern}$`, 'i');
}

const PATTERNS = Object.values(REPOSITORY_WIDE).flat().map(globToRegExp);

/**
 * True for a file the whole repository shares, which says nothing about where an incident sits.
 * @param {string} path Relative to the repository's root, with forward slashes.
 */
export const isRepositoryWide = (path) =>
  PATTERNS.some((pattern) => pattern.test(path.replace(/^\.?\/+/, '')));
