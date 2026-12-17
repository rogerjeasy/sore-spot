/**
 * The calls behind a site's first week: every proposed file waiting for the viewer, approved in
 * one pass, and the incidents behind a follow-up's came-back count.
 */
import { readCameBackRows } from '../services/cameBack';
import { approveProposals, readProposals } from '../services/proposals';
import type { Handlers } from './resolverKit';

export const dayOneHandlers: Pick<
  Handlers,
  'getCameBackRows' | 'getProposals' | 'approveProposals'
> = {
  getCameBackRows: (payload) => readCameBackRows(payload.followUpId),
  getProposals: (_payload, caller) => readProposals(caller.actor.accountId),
  approveProposals: async (payload, caller) => ({
    message: await approveProposals(
      Array.isArray(payload?.approvals) ? payload.approvals : [],
      await caller.named(),
    ),
  }),
};
