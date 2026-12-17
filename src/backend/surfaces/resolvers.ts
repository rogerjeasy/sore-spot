/** Every call a screen can make. Each handler is a thin step from the contract to a service. */
import { renderForAgent } from '../../shared/agentText';
import { asWorld } from '../../shared/domain';
import type { ChangeInput, CheckScreenResult, Done } from '../../shared/api';
import { parsePathList } from '../../core/paths';
import { formatDate, plural } from '../../shared/format';
import { CONFIRM_WHO } from '../../shared/verdictWords';
import { giveAnswer } from '../services/answers';
import { answerFromScreen } from './answerPayload';
import { confirmAnswer, confirmAnswersOnWorkItem } from '../services/confirmations';
import { readBoard } from '../services/board';
import { check } from '../services/check';
import { readHurtsMost } from '../services/gadget';
import type { Settled } from '../services/lifecycle';
import { readNumberRows } from '../services/numberRows';
import { readCameBackRows } from '../services/cameBack';
import { approveProposals, readProposals } from '../services/proposals';
import { readPanel } from '../services/panel';
import { readFollowUpPage } from '../services/followUpPage';
import { acceptRisk, retireSoreSpot } from '../services/acceptance';
import { approveReview } from '../services/review';
import { readReview } from '../services/reviewView';
import { readSettingsView, saveSettings } from '../services/settingsService';
import {
  issueDeploySecret,
  pairBridge,
  readBridge,
  setBridgePublic,
  unpairBridge,
} from '../services/bridgePairing';
import { requestScanByViewer } from '../services/siteScan';
import { openCleanupTask } from '../services/stopgaps';
import {
  readCheckOptions,
  readStart,
  requestOwnIncident,
  requestOwnRemove,
  requestSampleLoad,
  requestSampleRemove,
} from '../services/start';
import { recordDeployment } from '../services/testPipeline';
import { readChain } from '../services/chain';
import { confirmLive } from '../services/confirmLive';
import { decidePlaceRename } from '../services/renames';
import { requestDraft } from '../services/drafter';
import { assignFollowUp } from '../services/assign';
import { agentsFor, handToAgent } from '../services/handOff';
import { approvePullRequestFiles } from '../services/pullRequestApproval';
import { decideRepositoryPlace } from '../services/repositoryPlaces';
import { UserError } from '../services/workItems';
import { CONFIRM_ALL } from '../../shared/verdictWords';
import { readSettings } from '../store/support/settings';
import type { Caller, Handlers } from './resolverKit';
import { defineResolver } from './resolverKit';

const cleanPaths = (paths: readonly string[] | undefined): string[] =>
  parsePathList((paths ?? []).join('\n'));

/** The same check twice: once counted, as the person; once as a preview of an agent's call. */
async function checkOnScreen(input: ChangeInput, caller: Caller): Promise<CheckScreenResult> {
  const change = {
    workItemKey: input.workItemKey?.trim() || undefined,
    repository: input.repository?.trim() || undefined,
    paths: cleanPaths(input.paths),
    readers: ['user'] as const,
  };
  if (change.paths.length === 0 && !change.workItemKey)
    throw new UserError('Name at least one file, or a work item.');
  const you = await check({ ...change, actor: caller.actor, surface: 'check_screen' });
  const agentActor = { kind: 'agent' as const, accountId: caller.actor.accountId };
  // The preview records nothing, but the text is what an agent with this work item is told.
  const agent = await check({ ...change, actor: agentActor, surface: 'tool', preview: true });
  return { you, agent: renderForAgent({ ...agent, rehearsal: you.rehearsal }) };
}

function healingLine(settled: readonly Settled[], verb: string): Done {
  const healed = settled.filter((each) => each.changed && each.state === 'healed').length;
  const reopened = settled.filter((each) => each.changed && each.state === 'open').length;
  if (healed > 0) return { message: `${verb} ${plural(healed, 'sore spot')} healed.` };
  if (reopened > 0) return { message: `${verb} ${plural(reopened, 'sore spot')} reopened.` };
  return { message: `${verb} Other follow-ups are still unfinished, so nothing healed yet.` };
}

const handlers: Handlers = {
  getStart: () => readStart(),
  scanSite: async (_payload, caller) => {
    await requestScanByViewer(caller.actor.accountId);
    return readStart();
  },
  loadSample: async (payload, caller) => {
    await requestSampleLoad(await caller.named(), payload?.world);
    return readStart();
  },
  removeSample: async () => {
    await requestSampleRemove();
    return readStart();
  },
  makeOwnIncident: async (payload, caller) => {
    await requestOwnIncident(payload, await caller.named());
    return readStart();
  },
  removeOwnIncident: async () => {
    await requestOwnRemove();
    return readStart();
  },
  getBoard: (payload) => readBoard(asWorld(payload?.world)),
  getHurtsMost: (payload) => readHurtsMost(payload?.limit ?? 5, asWorld(payload?.world)),
  getNumberRows: (payload) => readNumberRows(payload),
  getCameBackRows: (payload) => readCameBackRows(payload.followUpId),
  getCheckOptions: () => readCheckOptions(),
  checkChange: checkOnScreen,
  giveAnswer: async (payload, caller) => {
    const by = await caller.named();
    const given = await giveAnswer({
      // Only the card's own fields: never the pull request it binds to, nor a code host's files.
      ...answerFromScreen(payload),
      actor: caller.actor,
      by,
      surface: caller.issue ? 'panel' : 'check_screen',
      readers: ['user'],
    });
    // Where the person's own agent answered too, their answer waits for someone else.
    if (given.neededConfirmation) return { message: CONFIRM_WHO.afterOwnAgent };
    return {
      message:
        'Your answer is recorded. It shows on the work item and counts toward the follow-up.',
    };
  },
  confirmAnswer: async (payload, caller) => {
    await confirmAnswer(payload.answerId, await caller.named());
    return { message: 'Confirmed. The answer now stands with your name behind it.' };
  },
  confirmAnswers: async (payload, caller) => {
    // The work item comes from where the panel runs, never from the payload.
    if (!caller.issue) throw new UserError('This panel belongs on a work item.');
    const done = await confirmAnswersOnWorkItem(
      caller.issue.id,
      payload?.answerIds ?? [],
      await caller.named(),
    );
    return { message: CONFIRM_ALL.done(done.confirmed, caller.issue.key, done.leftForSomeoneElse) };
  },
  getReview: async (payload) => readReview(payload.soreSpotId, await readSettings()),
  approveReview: async (payload, caller) => {
    await approveReview(payload, await caller.named());
    return readReview(payload.soreSpotId, await readSettings());
  },
  acceptRisk: async (payload, caller) => {
    const terms = await acceptRisk(payload, await caller.named());
    return {
      message: `The risk is accepted until ${formatDate(terms.until)}. On that date the sore spot opens again.`,
    };
  },
  retireSoreSpot: async (payload, caller) => {
    await retireSoreSpot(payload, await caller.named());
    return { message: 'The sore spot is retired. It stays in the history, silent.' };
  },
  getAgents: (payload) => agentsFor(payload.followUpId),
  confirmLive: async (payload, caller) => {
    const settled = await confirmLive(payload.followUpId, payload.how ?? '', await caller.named());
    const healed = settled.some((each) => each.changed && each.state === 'healed');
    return {
      message: healed
        ? 'Confirmed. Nothing else was unfinished, so the sore spot healed. It says “confirmed live by” you.'
        : 'Confirmed. The follow-up counts now; other work is still unfinished.',
    };
  },
  decideRename: async (payload, caller) => ({
    message: await decidePlaceRename(
      payload.soreSpotId,
      payload.renameId,
      payload.approve === true,
      await caller.named(),
    ),
  }),
  getProposals: (_payload, caller) => readProposals(caller.actor.accountId),
  approveProposals: async (payload, caller) => ({
    message: await approveProposals(
      Array.isArray(payload?.approvals) ? payload.approvals : [],
      await caller.named(),
    ),
  }),
  approvePullRequestFiles: async (payload, caller) => ({
    message: await approvePullRequestFiles(payload, await caller.named()),
  }),
  decideRepositoryPlace: async (payload, caller) => ({
    message: await decideRepositoryPlace(
      { ...payload, approve: payload.approve === true },
      await caller.named(),
    ),
  }),
  getChain: async (payload, caller) =>
    readChain(payload.soreSpotId, await caller.named(), caller.cloudId),
  requestDraft: async (payload, caller) => {
    await requestDraft(payload.soreSpotId, await caller.named());
    return { message: 'Drafting. The draft appears here in a few seconds.' };
  },
  handToAgent: async (payload, caller) => ({
    message: await handToAgent(payload.followUpId, payload.agentAccountId, await caller.named()),
  }),
  assignFollowUp: async (payload) => ({ message: await assignFollowUp(payload) }),
  getPanel: (payload, caller) => {
    if (!caller.issue) throw new UserError('This panel belongs on a work item.');
    return readPanel({
      issueId: caller.issue.id,
      issueKey: caller.issue.key,
      viewer: caller.actor,
      paths: cleanPaths(payload?.paths),
      repository: payload?.repository,
    });
  },
  getFollowUp: async (payload) => {
    const panel = await readFollowUpPage(payload.followUpId);
    if (!panel) throw new UserError('This work item is not a follow-up of any sore spot.');
    return panel;
  },
  recordDeployment: async (payload, caller) => {
    const settled = await recordDeployment({ ...payload, by: await caller.named() });
    const verb =
      payload.state === 'successful'
        ? 'Deployment recorded by hand.'
        : 'Rollback recorded by hand.';
    return healingLine(settled, verb);
  },
  openCleanupTask: async (payload, caller) => {
    const task = await openCleanupTask(payload.soreSpotId, await caller.named());
    return { message: `${task.key} is open: ${task.title}.` };
  },
  getSettings: () => readSettingsView(),
  saveSettings: async (payload, caller) => saveSettings(payload, await caller.named()),
  getBridge: () => readBridge(),
  pairBridge: async (payload, caller) => pairBridge(payload, await caller.named()),
  issueDeploySecret: async (payload, caller) =>
    issueDeploySecret(String(payload?.id ?? ''), await caller.named()),
  unpairBridge: (payload) => unpairBridge(String(payload?.id ?? '')),
  setBridgePublic: (payload) =>
    setBridgePublic(String(payload?.id ?? ''), payload?.publicRepository !== false),
};

export const resolver = defineResolver(handlers);
