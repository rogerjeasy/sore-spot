/** The words of "Start here" that say what is happening, what goes, and what to do next. */
import { age, plural } from './format';
import type { ScanView } from './views/start';

/** The first visit: the page waits while Sore Spot gets ready on this site. */
export const FIRST_LOOK = {
  spinner: 'Getting Sore Spot ready on this site',
  detail:
    'The first visit sets up Sore Spot’s storage and reads this site’s priorities, fields and incidents: under a minute. After that, this page opens at once.',
} as const;

/** Under "Your site": the product's first word, defined where it first appears. */
export const SORE_SPOT_IN_A_LINE =
  'A sore spot is code an incident touched whose follow-up has not shipped. It warns anyone who changes that code until the follow-up is in production.';

/** While the site's own incidents are read. */
export const READING_SITE = {
  spinner: 'Reading this site’s incidents',
  detail: 'Usually under a minute. Meanwhile, try the sample world: it is kept apart.',
} as const;

/**
 * What leads "Start here": the site's own incidents once some were found, otherwise the
 * sample world, with the scan said in one line of words rather than a row of zeros.
 */
export type ScanLead = 'reading' | 'failed' | 'nothing' | 'found';

export function scanLead(scan: ScanView, hasRecurrence = false): ScanLead {
  // A site read again keeps leading with what it found before, so the page does not jump.
  if (scan.incidentsFound > 0 || hasRecurrence) return 'found';
  if (scan.status === 'running' || scan.status === 'never') return 'reading';
  return scan.status === 'failed' ? 'failed' : 'nothing';
}

/**
 * Start here's button to the sore spots the scan proposed. Their words are reviewed; the files
 * a fix changed are approved elsewhere (PROPOSALS), so the two never share a noun.
 */
export const reviewNewSoreSpots = (count: number): string =>
  `Review ${plural(count, 'new sore spot')}`;

/** The scan in one sentence: what was read, and what it means for what to do next. */
export function scanLine(scan: ScanView): string {
  if (scan.status === 'running' || scan.status === 'never') return `${READING_SITE.spinner}.`;
  if (scan.status === 'failed')
    return 'This site’s incidents could not be read. Read them again, or try the sample world.';
  if (scan.incidentsFound === 0)
    return 'Sore Spot read this site: no resolved incident has linked work yet, so nothing is sore. Try the sample world to see the whole loop.';
  const found = `Found ${plural(scan.incidentsFound, 'resolved incident')} with linked work.`;
  if (scan.withUnfinished === 0)
    return `${found} All of that work is finished, so nothing is sore.`;
  const oldest = scan.oldestDays === undefined ? '' : `, the oldest open ${age(scan.oldestDays)}`;
  const them = scan.withUnfinished === 1 ? '1 of them has' : `${scan.withUnfinished} of them have`;
  return `${found} ${them} an unfinished follow-up${oldest}.`;
}

/** Asking Rovo, for a site that has it, and the same tools for a site that does not. */
export const ROVO = {
  title: 'Try it with an agent',
  howTo:
    'If this site has Ask Rovo in Jira’s top bar, open it, choose Agents, then Sore Spot, and paste one of these. It answers from the same records.',
  /** The fold that holds the way in without Rovo, as it reads after "Show" or "Hide". */
  withoutFold: 'how to ask a coding agent instead',
  without:
    'A coding agent reaches the same seven tools through Sore Spot’s MCP server, with or without Rovo. A site admin turns them on at admin.atlassian.com → Apps → Sites → this site → Connected apps → Sore Spot → Tools. Then, in Claude Code:',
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

/** "More", folded at the foot of "Start here": everything a first visit does not need. */
export const MORE = {
  title: 'More',
  howItWorks: 'How it works',
  fernhill: 'Or an invented company: Fernhill Tickets',
  switchedOff: (count: number): string => `${plural(count, 'thing')} off on this site`,
  /** The fold's one line: what is inside, named in the order it is shown. */
  summary: (parts: { agent: boolean; fernhill: boolean; switchedOff: boolean }): string => {
    const named = [
      'how it works and the words it uses',
      parts.agent ? 'asking an agent' : '',
      parts.fernhill ? 'a second sample world' : '',
      parts.switchedOff ? 'what is off on this site' : '',
    ].filter(Boolean);
    const last = named.pop() ?? '';
    const said = named.length ? `${named.join(', ')} and ${last}` : last;
    return `${said.charAt(0).toUpperCase()}${said.slice(1)}.`;
  },
} as const;

/**
 * The chart of incidents that came back: its legend in two words, and each bar's label short
 * enough that the chart does not cut it. A label that had to be shortened keeps its full
 * title, said under the chart.
 */
export const RECURRING_CHART = {
  series: 'Came back',
  /** Past this many characters the chart's axis cuts a label itself. */
  labelMax: 28,
} as const;

export function chartLabel(title: string, max: number = RECURRING_CHART.labelMax): string {
  if (title.length <= max) return title;
  const cut = title.slice(0, max - 1);
  const atWord = cut.lastIndexOf(' ');
  return `${(atWord > max / 2 ? cut.slice(0, atWord) : cut).trimEnd()}…`;
}

/** The bars' titles in full, top to bottom, when any label had to be shortened; else nothing. */
export function fullTitlesLine(titles: readonly string[]): string {
  if (titles.every((title) => chartLabel(title) === title)) return '';
  return `The bars in full, top to bottom: ${titles.map((title) => `“${title}”`).join('; ')}.`;
}
