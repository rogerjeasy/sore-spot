/** The words of "Start here" that say what is happening, what goes, and what to do next. */

/** The first visit: the page waits while Sore Spot gets ready on this site. */
export const FIRST_LOOK = {
  spinner: 'Getting Sore Spot ready on this site',
  detail:
    'The first visit sets up Sore Spot’s storage and looks at this site’s priorities, fields and incidents. It takes under a minute the first time. After that, this page opens at once.',
} as const;

/** Part 1 while the site's own incidents are read. */
export const READING_SITE = {
  spinner: 'Reading this site’s incidents',
  detail:
    'Usually under a minute the first time. Meanwhile, the sample world below can be loaded: it is kept apart from these counts.',
} as const;

/** Asking Rovo, for a site that has it, and the same tools for a site that does not. */
export const ROVO = {
  title: 'Try it with an agent',
  howTo:
    'If this site has Ask Rovo in Jira’s top bar, open it, choose Agents, then Sore Spot, and paste one of these. It answers from the same records as these pages.',
  without:
    'No Ask Rovo on this site? A coding agent reaches the same ten tools through Sore Spot’s MCP server. A site admin turns them on at admin.atlassian.com → Apps → Sites → this site → Connected apps → Sore Spot → Tools. Then, in Claude Code:',
  mcpCommand:
    'claude mcp add --transport http sore-spot https://mcp.atlassian.com/forge/21bfc380-4a78-40a3-92ab-d1de3e5bd714',
  afterCommand:
    'Then type /mcp, choose sore-spot, approve access in the browser, and ask it the same questions.',
  cost: 'Rovo needs to be switched on for this site, and its agents use Rovo credits.',
} as const;

/** What a remove button takes away, said before anything goes. */
export const REMOVE = {
  sample: {
    button: 'Remove the sample world',
    title: 'Remove the sample world?',
    confirm: 'Remove it',
    cancel: 'Keep it',
  },
  own: {
    button: 'Remove everything this made',
    title: 'Remove your incident?',
    confirm: 'Delete them',
    cancel: 'Keep them',
  },
} as const;

/** What removing the sample world takes away. */
export const removeSampleWhat = (projectKey?: string): string =>
  `${projectKey ? `Jira project ${projectKey}` : 'The sample world’s Jira project'} moves to Jira’s trash with every work item in it, including your own incident if you made it there. A site admin can restore the project from the trash. Sore Spot deletes the sample sore spots, counts and answers; loading the sample world again makes them anew.`;

/** What removing the visitor's own incident takes away. */
export const removeOwnWhat = (keys: readonly string[]): string =>
  `${keys.length ? keys.join(', ') : 'The three work items it made'}: the incident, its fix and its follow-up are deleted from Jira, with their links, and their sore spot is deleted from Sore Spot. This cannot be undone.`;

/** Part 3's project list, when it has nothing to offer: where a project can come from. */
export function noProjectLine(sample: { loading: boolean; canLoad: boolean }): string {
  const none = 'No project on this site lets you create work items yet.';
  if (sample.loading)
    return `${none} The sample world is loading: its project appears here when it is ready.`;
  if (sample.canLoad)
    return `${none} Load the sample world above and make your incident in its project, or create a project in Jira and come back.`;
  return `${none} Create a project in Jira, or ask a Jira admin for the right to create work in one, and come back.`;
}

/** How to walk a loop again from its first step, once a step was skipped. */
export const START_AGAIN = {
  sample: 'To walk it in order, remove the sample world and load it again.',
  own: 'To walk it in order, remove your incident and make it again.',
} as const;
