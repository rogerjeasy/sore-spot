/** The pressure panel on a follow-up's own work item (description, section 8.3). */
import { ageInDays } from '../../core/pressure';
import { targetStatus } from '../../core/target';
import { deployedBeforeDoneLine, evidenceLine } from '../../shared/evidenceWords';
import { rankComparison } from '../../shared/rankWords';
import type { EffectiveSettings } from '../../shared/settings';
import type { RelatedIncident } from '../../shared/views/card';
import type {
  DeploymentStatus,
  FollowUpPressure,
  PressurePanel,
} from '../../shared/views/pressure';
import { countIssues, jqlList } from '../jira/issues';
import { listEntriesOf } from '../store/catalogue/footprint';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { listWaitingFor } from '../store/ledger/waiting';
import type { SoreSpotWithState, WorkItemRow } from '../store/rows';
import { toWaitingItems } from './board';
import type { Withheld } from './confirmLive';
import { healsThrough, mayEditEvery } from './followUpReach';
import {
  confirmOffered,
  searchUndatedFor,
  searchWithheldFor,
  undatedLine,
  withheldLine,
} from './confirmLive';
import { isOwnDemoRecord } from './demoRecords';
import type { FollowUp } from './followUps';
import { loadFollowUps } from './followUps';
import { readHealingOutcome } from './healingOutcome';
import { splitNoise } from './linkedNoise';
import { loadPressure, targetOf } from './pressure';
import { readableIds, visibleWaiting } from './readers';
import { toPerson, toRelatedIncident, toWorkItemRef } from './refs';

interface Subject {
  item: WorkItemRow;
  soreSpots: SoreSpotWithState[];
  /** The sore spots its deployment heals (followUpReach.ts): each one's right is needed. */
  healsAt: SoreSpotWithState[];
  followUp: FollowUp;
}

async function loadSubject(
  item: WorkItemRow,
  settings: EffectiveSettings,
): Promise<Subject | undefined> {
  const roles = await listRolesOfWorkItems([item.id]);
  const soreSpots = await findSoreSpots([...new Set(roles.map((role) => role.soreSpotId))]);
  const followUp = (await loadFollowUps(soreSpots, settings)).find(
    (each) => each.item.id === item.id,
  );
  if (!followUp) return undefined;
  const mine = new Set(roles.map((role) => role.soreSpotId));
  const heals = new Set(roles.filter(healsThrough).map((role) => role.soreSpotId));
  return {
    item,
    followUp,
    soreSpots: soreSpots.filter((soreSpot) => mine.has(soreSpot.id)),
    healsAt: soreSpots.filter((soreSpot) => heals.has(soreSpot.id)),
  };
}

/** A follow-up that already counts has no pressure, and no rank. */
function restingPressure(subject: Subject, settings: EffectiveSettings): FollowUpPressure {
  const { item } = subject;
  const ageDays = ageInDays(item.createdAt, new Date(item.doneAt ?? Date.now()));
  return {
    followUp: toWorkItemRef(item),
    world: item.world,
    ageDays,
    target: targetStatus(ageDays, targetOf(subject.soreSpots, settings)),
    owner: toPerson(item.assigneeAccountId, item.assigneeName),
    priorityName: item.priorityName,
    declined: item.declined,
    proposedOnly: false,
    agentsMustAskIn: 0,
    rank: 0,
    of: 0,
    runInto: 0,
    byPeople: 0,
    byAgents: 0,
    plansChanged: 0,
    workWaiting: 0,
    incidents: subject.soreSpots.length,
    cameBack: 0,
  };
}

/** Work not yet started that names a sore service. Searched as the viewer, so it may differ. */
async function plannedInPath(subject: Subject): Promise<number | null> {
  const entries = await listEntriesOf(subject.soreSpots.map((soreSpot) => soreSpot.id));
  const services = entries
    .filter((entry) => entry.status === 'approved')
    .flatMap((entry) => entry.serviceName ?? []);
  if (services.length === 0) return 0;
  const jql = `component in (${jqlList([...new Set(services)])}) AND statusCategory = "To Do" AND issue != ${subject.item.id}`;
  try {
    return await countIssues(jql, 'user');
  } catch {
    return null;
  }
}

/** Incidents whose story the viewer may read. A restricted one is never named here. */
async function sharedIncidents(
  soreSpots: readonly SoreSpotWithState[],
): Promise<RelatedIncident[]> {
  const readable = await readableIds(soreSpots);
  return soreSpots.filter((soreSpot) => readable.has(soreSpot.id)).map(toRelatedIncident);
}

function refusal(
  subject: Subject,
  settings: EffectiveSettings,
  context: { may: boolean; demo: boolean },
) {
  // Sample and "Make your own incident" records have no real pipeline, on any site.
  if (!settings.testPipelineOn && !context.demo)
    return 'A pipeline reports deployments to Jira on this site, so none is recorded by hand.';
  if (!context.may)
    return 'Recording a deployment needs the right to edit the incident, and every other incident it follows up.';
  if (subject.item.declined)
    return 'This follow-up was closed without being done. A declined follow-up never counts.';
  if (subject.item.statusCategory !== 'done' && !context.demo)
    return 'Move this work item to done first. A deployment is recorded for finished work.';
  return undefined;
}

/**
 * Done and waiting for production: the owner's "no code to deploy" at review is the only other
 * way it counts, so the panel says where that choice is.
 */
const NO_CODE_HINT =
  'If it changes no code, such as a runbook, the incident’s owner can say so at review: then done is enough.';

const reasonFor = (reason: string | undefined, verdict: string): string | undefined =>
  reason && verdict === 'awaiting_deployment' ? `${reason} ${NO_CODE_HINT}` : reason;

/** "Confirm it is live" (E4), for this follow-up and this viewer. */
function confirmFor(
  subject: Subject,
  context: { may: boolean; withheld: Withheld | undefined; undated: boolean },
  settings: EffectiveSettings,
): Promise<boolean> {
  const { evaluation } = subject.followUp;
  return confirmOffered(
    {
      item: subject.item,
      counts: evaluation.counts,
      mayDecide: context.may,
      evidenceKind: evaluation.evidence?.kind,
      evidenceState: evaluation.evidence?.state,
      searchWithheld: context.withheld,
      deployedBeforeDone: evaluation.deployedBeforeDoneDays !== undefined,
      undatedDeployment: context.undated,
      spansRepositories: evaluation.spansRepositories === true,
    },
    settings,
  );
}

/** What Jira's search sees and cannot settle: a mixed history, or a deployment it cannot date. */
async function unclearSearch(subject: Subject, settings: EffectiveSettings) {
  const { evaluation } = subject.followUp;
  const withheld = await searchWithheldFor(subject.item, evaluation, settings);
  const undated = !withheld && (await searchUndatedFor(subject.item, evaluation, settings));
  return { withheld, undated };
}

function reasonOf(
  key: string,
  refused: string | undefined,
  search: { withheld: Withheld | undefined; undated: boolean },
): string | undefined {
  if (search.withheld) return withheldLine(key, refused, search.withheld);
  return search.undated ? undatedLine(key, refused) : refused;
}

async function deploymentStatus(
  subject: Subject,
  settings: EffectiveSettings,
): Promise<DeploymentStatus> {
  const [may, demo] = await Promise.all([
    mayEditEvery(subject.healsAt),
    isOwnDemoRecord(subject.item),
  ]);
  const { evaluation } = subject.followUp;
  const evidence = evaluation.evidence;
  const { withheld, undated } = await unclearSearch(subject, settings);
  const reason = reasonOf(subject.item.itemKey, refusal(subject, settings, { may, demo }), {
    withheld,
    undated,
  });
  // Deployed long before Done: that, not how a deployment is recorded, is why it waits.
  const days = evaluation.deployedBeforeDoneDays;
  const said =
    days === undefined ? reasonFor(reason, evaluation.verdict) : deployedBeforeDoneLine(days);
  const deployedByHand = evidence?.kind === 'E3' && evidence.state === 'successful';
  const canConfirm = await confirmFor(subject, { may, withheld, undated }, settings);
  return {
    canConfirm,
    canRecord: reason === undefined && !evaluation.counts,
    canRollBack: (settings.testPipelineOn || demo) && may && deployedByHand,
    reason: evaluation.counts ? undefined : said,
    latest: evidence
      ? { state: evidence.state, line: evidenceLine(evaluation), at: evidence.at }
      : undefined,
    alsoMovesToDone: demo && subject.item.statusCategory !== 'done',
    demo,
  };
}

export async function readPressurePanel(
  item: WorkItemRow,
  settings: EffectiveSettings,
): Promise<PressurePanel | undefined> {
  const subject = await loadSubject(item, settings);
  if (!subject) return undefined;
  const [book, waiting, planned, incidents, deployment] = await Promise.all([
    loadPressure(item.world, settings, new Date(), 'viewer'),
    listWaitingFor(item.id).then(visibleWaiting),
    plannedInPath(subject),
    sharedIncidents(subject.soreSpots),
    deploymentStatus(subject, settings),
  ]);
  // The same ranking as the board: an incident or an alert linked as work is never ranked.
  const { ranked: rows, linked } = splitNoise(book, settings);
  const isItem = (row: FollowUpPressure) => row.followUp.id === item.id;
  const asLinked = linked.find(isItem);
  const ranked = rows.find(isItem) ?? (asLinked && { ...asLinked, rank: 0, of: 0 });
  const done = subject.followUp.evaluation.counts;
  const at = rows.findIndex(isItem);
  return {
    ...(ranked ?? restingPressure(subject, settings)),
    ...(at >= 0 ? { comparison: rankComparison(rows, at) } : {}),
    waitingItems: await toWaitingItems(waiting),
    sharedIncidents: incidents,
    plannedInPath: planned,
    done,
    doneInJira: !done && !subject.item.declined && subject.item.statusCategory === 'done',
    deployment,
    outcome: done ? await readHealingOutcome(item.id, subject.soreSpots) : undefined,
  };
}
