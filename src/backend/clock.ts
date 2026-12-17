/**
 * Whose day it is. A date on a screen is put into words in the reader's time zone; a
 * date written in the background, such as in a comment, in the site's own.
 */
import { sayReplayDates, showDatesIn } from '../shared/format';
import { readSettings } from './store/support/settings';

export async function setClock(viewerZone?: string): Promise<void> {
  // Each call starts with real dates; a reading of the sample world turns its replay on.
  sayReplayDates(undefined);
  showDatesIn(viewerZone ?? (await readSettings()).site.timeZone);
}
