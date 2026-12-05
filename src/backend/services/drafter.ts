/**
 * The drafter (architecture, section 14; decision Y3). The owner asks; the queue calls
 * Forge's model, which may take longer than a screen may wait; the draft is shown beside
 * the owner's own words. Nothing reads a draft but the owner. With the setting off, or the
 * cap reached, the owner writes the words, as they always can.
 */
import { chat, list } from '@forge/llm';
import { draftMessages, parseDraft, pickModel } from '../../core/drafting';
import type { DraftingView } from '../../shared/views/review';
import type { EffectiveSettings } from '../../shared/settings';
import { readIncidentText } from '../jira/incidentText';
import { enqueue } from '../jobs/queue';
import type { Requester } from '../requester';
import { findWorkItems, listRoles } from '../store/catalogue/workItems';
import { findSoreSpot } from '../store/catalogue/soreSpots';
import {
  createDraft,
  draftsOf,
  findDraft,
  markDrafted,
  markDraftFailed,
} from '../store/catalogue/modelDrafts';
import type { ModelDraftRow, SoreSpotWithState } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { claimOnce } from '../store/support/claims';
import { requireOwner } from './owner';
import { UserError } from './workItems';

const MAX_TOKENS = 600;

export async function requestDraft(soreSpotId: string, by: Requester): Promise<void> {
  const soreSpot = await requireOwner(soreSpotId);
  const { drafting } = await readSettings();
  if (!drafting.on) throw new UserError('Drafting is switched off in the rules. Write the words.');
  const drafts = await draftsOf(soreSpot.id);
  if (drafts.some((draft) => draft.status === 'pending'))
    throw new UserError('A draft is already being written.');
  if (drafts.length >= drafting.perSoreSpot)
    throw new UserError('This sore spot has had all the drafts the rules allow. Write the words.');
  // Two requests at once both see the same count; only one may claim the next number.
  if (!(await claimOnce(`draft:${soreSpot.id}:${drafts.length + 1}`)))
    throw new UserError('A draft is already being written.');
  const draft = await createDraft({
    soreSpotId,
    requestedByAccountId: by.accountId,
    requestedByName: by.name,
  });
  await enqueue({ type: 'draft', draftId: draft.id });
}

async function followUpTitles(soreSpotId: string): Promise<string[]> {
  const roles = (await listRoles(soreSpotId)).filter((role) => role.role === 'follow_up');
  return (await findWorkItems(roles.map((role) => role.workItemId))).map((item) => item.title);
}

async function sourceOf(soreSpot: SoreSpotWithState) {
  const [reviewText, followUps] = await Promise.all([
    readIncidentText(soreSpot.incidentId).catch(() => ''),
    followUpTitles(soreSpot.id),
  ]);
  return {
    incidentTitle: soreSpot.incidentTitle,
    reviewText,
    followUps,
    stopgap: soreSpot.stopgap,
  };
}

const replyText = (content: unknown): string =>
  typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content.map((part: { text?: string }) => part.text ?? '').join('')
      : '';

/** The queue's job: one call to the model, and the draft stored for the owner. */
export async function runDraft(draftId: string): Promise<void> {
  const draft = await findDraft(draftId);
  if (draft?.status !== 'pending') return;
  const [soreSpot, settings] = await Promise.all([findSoreSpot(draft.soreSpotId), readSettings()]);
  if (!soreSpot) return void (await markDraftFailed(draftId, 'The sore spot no longer exists.'));
  let model: string | undefined;
  try {
    model = pickModel((await list()).models, settings.drafting.modelClass);
    if (!model) throw new Error('No model is active for drafting.');
    const messages = draftMessages(await sourceOf(soreSpot));
    const response = await chat({ model, messages, max_completion_tokens: MAX_TOKENS });
    const words = parseDraft(replyText(response.choices[0]?.message.content));
    if (!words) throw new Error('The model’s reply held no usable draft.');
    await markDrafted(draftId, { model, ...words });
  } catch (error) {
    await markDraftFailed(draftId, error instanceof Error ? error.message : String(error), model);
  }
}

const toDraftWords = (row: ModelDraftRow) =>
  row.status === 'done'
    ? {
        whatHappened: row.whatHappened ?? '',
        watchFor: row.watchFor ?? '',
        signs: row.signs ?? '',
        model: row.model ?? '',
        at: row.doneAt ?? row.requestedAt,
      }
    : undefined;

/** What the review page shows of drafting: the newest draft, and whether more may be asked. */
export async function readDrafting(
  soreSpotId: string,
  settings: EffectiveSettings,
): Promise<DraftingView> {
  const drafts = await draftsOf(soreSpotId);
  const latest = drafts[0];
  return {
    on: settings.drafting.on,
    used: drafts.length,
    cap: settings.drafting.perSoreSpot,
    pending: latest?.status === 'pending',
    failed:
      latest?.status === 'failed'
        ? 'The last draft could not be written. Write the words, or ask again.'
        : undefined,
    latest: drafts.map(toDraftWords).find(Boolean),
  };
}
