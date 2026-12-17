/** Where Sore Spot's own pages live in Jira, worked out from where this module runs. */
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
  followUp: (followUpId: string) => `/follow-up/${followUpId}`,
} as const;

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
