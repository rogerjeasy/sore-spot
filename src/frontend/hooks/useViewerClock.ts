import { useProductContext } from '@forge/react';
import { showDatesIn } from '../../shared/format';

// The browser's zone is known at once, so the very first call already carries it.
showDatesIn(Intl.DateTimeFormat().resolvedOptions().timeZone);

/** Dates are said in the reader's own time zone: the one in their Jira profile, when known. */
export function useViewerClock(): void {
  const zone = useProductContext()?.timezone;
  if (zone) showDatesIn(zone);
}
