// Lint rules that keep the code small and the layers honest.
import tseslint from 'typescript-eslint';

const sizeLimits = {
  'max-lines': ['error', { max: 220, skipBlankLines: true, skipComments: true }],
  'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
  'max-params': ['error', 4],
  'max-depth': ['error', 3],
  complexity: ['error', 12],
};

/** The core is plain rules: it may import nothing from the platform or the layers around it. */
const corePurity = {
  'no-restricted-imports': [
    'error',
    { patterns: ['@forge/*', '**/backend/**', '**/frontend/**', 'react'] },
  ],
};

export default tseslint.config(
  { ignores: ['**/node_modules', 'dist', '**/.forge'] },
  ...tseslint.configs.recommended,
  {
    // The Jira app, and its Bitbucket companion, under the same rules.
    files: ['src/**/*.{ts,tsx}', 'bitbucket/src/**/*.{ts,tsx}'],
    rules: {
      ...sizeLimits,
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['warn', 'error', 'info'] }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // The GitHub Action: plain JavaScript that runs on Node alone, under the same size rules.
    files: ['github/**/*.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly', fetch: 'readonly' } },
    rules: { ...sizeLimits, eqeqeq: ['error', 'always'] },
  },
  { files: ['src/core/**/*.ts'], rules: corePurity },
  {
    files: ['src/shared/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['@forge/*', '**/backend/**'] }] },
  },
  {
    files: ['src/frontend/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['**/backend/**', '@forge/api'] }] },
  },
  {
    // Tests: the same hygiene, but tables of cases are long by nature.
    files: ['test/**/*.ts'],
    rules: {
      eqeqeq: ['error', 'always'],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    // Tests of the plain rules hold the same line as the rules: no platform, no layers around.
    files: ['test/core/**/*.ts', 'test/shared/**/*.ts'],
    rules: corePurity,
  },
  {
    // Seed data and SQL text are long by nature, not by complexity.
    files: ['src/backend/sample/data/**/*.ts', 'src/backend/store/schema/**/*.ts'],
    rules: { 'max-lines': 'off' },
  },
);
