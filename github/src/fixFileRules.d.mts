/** Types of fixFileRules.mjs, for the Jira app, which reads it from TypeScript. */
export declare const REPOSITORY_WIDE: Readonly<{
  papers: string[];
  lockFiles: string[];
  lintAndFormat: string[];
  ci: string[];
  tooling: string[];
}>;
export declare const UMBRELLA_COMMITS: number;
export declare const FILES_PER_KEY: number;
export declare function globToRegExp(glob: string): RegExp;
export declare const isRepositoryWide: (path: string) => boolean;
