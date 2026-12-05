import { router } from '@forge/bridge';
import { useProductContext } from '@forge/react';
import { appPageUrl } from '../links';

export type OpenAppPage = (route: string) => void;

/** Opens one of Sore Spot's own pages from a module that lives elsewhere in Jira. */
export function useOpenAppPage(): OpenAppPage {
  const context = useProductContext();
  return (route) => {
    const url = appPageUrl(context?.localId, route);
    if (url) void router.open(url);
  };
}
