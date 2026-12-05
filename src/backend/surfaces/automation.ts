/**
 * The Automation action (architecture, section 7.5): a team's flow, "when a deployment
 * succeeds, tell Sore Spot", calls this with the work item's key. It only asks the pulse to
 * look now, once at once and once a little later, because Jira's search can lag behind a
 * deployment. Anything Sore Spot does not know is left alone, quietly.
 */
import { enqueue } from '../jobs/queue';
import { findWorkItemByKey } from '../store/catalogue/workItems';
import { ensureReady } from './setup';

interface HintPayload {
  workItemKey?: unknown;
}

type HintResult = { errors: Array<{ message: string }> } | { looked: boolean };

const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
/** Jira's search indexes a deployment within a few minutes. */
const SECOND_LOOK_SECONDS = 180;

export async function deploymentHint(payload: HintPayload): Promise<HintResult> {
  const key =
    typeof payload?.workItemKey === 'string' ? payload.workItemKey.trim().toUpperCase() : '';
  if (!KEY.test(key))
    return {
      errors: [
        { message: `Sore Spot needs a work item key, such as PAY-312. It was given "${key}".` },
      ],
    };
  await ensureReady();
  const item = await findWorkItemByKey(key);
  // Not a follow-up Sore Spot knows: nothing to look at, and nothing wrong with the flow.
  if (!item) return { looked: false };
  await enqueue({ type: 'look_now', workItemId: item.id });
  await enqueue({ type: 'look_now', workItemId: item.id }, SECOND_LOOK_SECONDS);
  return { looked: true };
}
