/** Types of agentNames.mjs, for the Bitbucket app, which reads it from TypeScript. */
export declare const NOT_AGENTS: string[];
export declare const isAgentLogin: (login: string | undefined) => boolean;
export declare const isNotAnAgent: (login: string | undefined) => boolean;
export declare function signedByAgent(
  signature: { name?: string; email?: string } | null | undefined,
): boolean;
export declare const namesAnAgent: (message: string) => boolean;
