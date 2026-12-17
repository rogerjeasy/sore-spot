/** A follow-up's page in the app, opened by its id: only for those who may open it in Jira. */
import type { PressurePanel } from '../../shared/views/pressure';
import { findWorkItem } from '../store/catalogue/workItems';
import { readSettings } from '../store/support/settings';
import { readPressurePanel } from './pressurePanel';
import { browsableIncidents } from './readers';

/**
 * Its title, owner and counts, read by the app, are shown only when Jira says the viewer may
 * open the work item. Otherwise it is as if it were no follow-up at all.
 */
export async function readFollowUpPage(followUpId: string): Promise<PressurePanel | undefined> {
  const item = await findWorkItem(followUpId);
  if (!item || !(await browsableIncidents([item.id])).has(item.id)) return undefined;
  return readPressurePanel(item, await readSettings());
}
