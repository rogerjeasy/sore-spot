/** Where Sore Spot's own pages live in Jira, worked out from where this module runs. */
import { PAGE_TITLE } from '../shared/pageWords';

const EXTENSION = /extension\/([^/]+)\/([^/]+)\//;

/** The address of the Sore Spot page, from a module's `localId`. */
export function appPageUrl(localId: string | undefined, route = ''): string | undefined {
  const match = localId ? EXTENSION.exec(localId) : null;
  if (!match) return undefined;
  return `/jira/apps/${match[1]}/${match[2]}${route}`;
}

export const ROUTE = {
  start: '/start',
  board: '/board',
  check: '/check',
  rules: '/rules',
  /** Settings, opened at pairing a code host. */
  pairing: '/rules?open=pairing',
  review: (soreSpotId: string) => `/review/${soreSpotId}`,
  /** Every proposed file waiting for the viewer, in one pass. */
  proposals: '/proposals',
  followUp: (followUpId: string) => `/follow-up/${followUpId}`,
} as const;

/** The four places, in the order of the tabs on every page. The route ids stay as they were. */
export const PAGES = [
  { title: PAGE_TITLE.start, route: ROUTE.start },
  { title: PAGE_TITLE.board, route: ROUTE.board },
  { title: PAGE_TITLE.check, route: ROUTE.check },
  { title: PAGE_TITLE.rules, route: ROUTE.rules },
] as const;

const BOARD_TAB = 1;

/**
 * Paths a person may type for a page, beside its route id: each page's own name. Without
 * them, /settings silently opened Start here.
 */
export const ALIASES: Readonly<Record<string, string>> = {
  '/settings': ROUTE.rules,
  '/follow-ups': ROUTE.board,
};

/**
 * The tab a path belongs to. A sore spot's review and a follow-up's page are reached from
 * Follow-ups, so they sit under it; anything unknown opens at Start here, as the router does.
 */
export function tabOf(pathname: string): number {
  if (
    pathname.startsWith('/review/') ||
    pathname.startsWith('/follow-up/') ||
    pathname === ROUTE.proposals
  )
    return BOARD_TAB;
  const route = ALIASES[pathname] ?? pathname;
  const index = PAGES.findIndex((page) => route === page.route);
  return index === -1 ? 0 : index;
}

export interface CheckPrefill {
  workItem?: string;
  path?: string;
  repository?: string;
}

export function checkRoute(prefill: CheckPrefill = {}): string {
  const query = Object.entries(prefill)
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}=${encodeURIComponent(value as string)}`)
    .join('&');
  return query ? `${ROUTE.check}?${query}` : ROUTE.check;
}

export function readPrefill(search: string): CheckPrefill {
  const pairs = search.replace(/^\?/, '').split('&').filter(Boolean);
  const found = Object.fromEntries(
    pairs.map((pair) => {
      const [name = '', value = ''] = pair.split('=');
      return [name, decodeURIComponent(value)];
    }),
  );
  return { workItem: found.workItem, path: found.path, repository: found.repository };
}
