/**
 * Records Sore Spot itself created: the sample world, and "Make your own incident".
 * For these, and only these, "Record a production deployment" also moves the follow-up
 * to done, as merging its change would. The screen says so before the button is pressed.
 */
import { listCreated } from '../store/support/records';
import type { WorkItemRow } from '../store/rows';

export async function isOwnDemoRecord(item: WorkItemRow): Promise<boolean> {
  if (item.world === 'sample') return true;
  const created = await listCreated('form');
  return created.some((record) => record.kind === 'issue' && record.recordId === item.id);
}
