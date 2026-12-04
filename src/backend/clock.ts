/**
 * Whose day it is. A date on a screen is put into words in the reader's time zone; a
 * date written in the background, such as in a comment, in the site's own.
 */
import { showDatesIn } from '../shared/format';
import { readSettings } from './store/support/settings';

export async function setClock(viewerZone?: string): Promise<void> {
  showDatesIn(viewerZone ?? (await readSettings()).site.timeZone);
}
