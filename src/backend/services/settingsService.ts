/** Reading and changing the team's rules. A change needs a Jira admin, checked each time. */
import { route } from '@forge/api';
import type { DraftingRules, TargetWeeks, TeamSettings } from '../../shared/settings';
import { DEFAULT_SETTINGS } from '../../shared/settings';
import type { SettingsView } from '../../shared/views/settings';
import { jiraGet } from '../jira/client';
import { isJiraAdmin } from '../jira/viewerReader';
import { enqueue } from '../jobs/queue';
import type { Requester } from '../requester';
import { readSettings, readTeamSettings, writeTeamSettings } from '../store/support/settings';
import { UserError } from './workItems';

const MAX_LEVELS = 10;
const MAX_NAMES = 50;

async function readLinkTypes(): Promise<string[]> {
  try {
    const response = await jiraGet<{ issueLinkTypes?: Array<{ name: string }> }>(
      'app',
      route`/rest/api/3/issueLinkType`,
    );
    return (response.issueLinkTypes ?? []).map((type) => type.name);
  } catch {
    return [];
  }
}

export async function readSettingsView(): Promise<SettingsView> {
  const [team, effective, canEdit, linkTypes] = await Promise.all([
    readTeamSettings(),
    readSettings(),
    isJiraAdmin(),
    readLinkTypes(),
  ]);
  return {
    team,
    site: effective.site,
    priorityOrder: effective.priorityOrder,
    testPipelineOn: effective.testPipelineOn,
    canEdit,
    linkTypes,
  };
}

const cleanNames = (names: readonly string[] | undefined): string[] =>
  [...new Set((names ?? []).map((name) => name.trim()).filter(Boolean))].slice(0, MAX_NAMES);

const clampLevels = (value: number | undefined, fallback: number): number =>
  Number.isInteger(value) ? Math.min(MAX_LEVELS, Math.max(0, value as number)) : fallback;

/** Keeps only what the settings may hold, whatever the request carried. */
function sanitize(input: TeamSettings): TeamSettings {
  const answerLevels = clampLevels(input.answerLevels, DEFAULT_SETTINGS.answerLevels);
  return {
    incidentTypes: cleanNames(input.incidentTypes),
    incidentLabels: cleanNames(input.incidentLabels),
    followUpMarking: {
      labels: cleanNames(input.followUpMarking?.labels),
      linkTypes: cleanNames(input.followUpMarking?.linkTypes),
      workTypes: cleanNames(input.followUpMarking?.workTypes),
    },
    fixMarking: {
      labels: cleanNames(input.fixMarking?.labels),
      linkTypes: cleanNames(input.fixMarking?.linkTypes),
      workTypes: cleanNames(input.fixMarking?.workTypes),
    },
    declinedNames: cleanNames(input.declinedNames),
    priorityOrder: cleanNames(input.priorityOrder),
    answerLevels,
    // A person can only be asked to confirm an answer that is asked for.
    confirmLevels: Math.min(
      answerLevels,
      clampLevels(input.confirmLevels, DEFAULT_SETTINGS.confirmLevels),
    ),
    // Hands off is the strictest line, so it never reaches further than an answer is asked.
    handsOffLevels: Math.min(
      answerLevels,
      clampLevels(input.handsOffLevels, DEFAULT_SETTINGS.handsOffLevels),
    ),
    defaultAudience: ['auto', 'shared', 'limited'].includes(input.defaultAudience)
      ? input.defaultAudience
      : DEFAULT_SETTINGS.defaultAudience,
    testPipeline: ['auto', 'on', 'off'].includes(input.testPipeline)
      ? input.testPipeline
      : DEFAULT_SETTINGS.testPipeline,
    scanMonths: Math.min(
      60,
      Math.max(1, Math.round(input.scanMonths) || DEFAULT_SETTINGS.scanMonths),
    ),
    scanCap: Math.min(2000, Math.max(10, Math.round(input.scanCap) || DEFAULT_SETTINGS.scanCap)),
    silentFiles: cleanNames(input.silentFiles),
    weeklyDigest: input.weeklyDigest === true,
    drafting: cleanDrafting(input.drafting),
    targetWeeks: cleanTarget(input.targetWeeks),
    extras: input.extras === true,
    unnamedRepositoryReports: input.unnamedRepositoryReports === true,
  };
}

const clampWeeks = (value: number | undefined, fallback: number): number =>
  Math.min(52, Math.max(1, Math.round(value ?? fallback) || fallback));

function cleanTarget(input: TargetWeeks | undefined): TargetWeeks {
  const fallback = DEFAULT_SETTINGS.targetWeeks;
  return {
    severe: clampWeeks(input?.severe, fallback.severe),
    other: clampWeeks(input?.other, fallback.other),
  };
}

function cleanDrafting(input: DraftingRules | undefined): DraftingRules {
  const fallback = DEFAULT_SETTINGS.drafting;
  const cap = Math.round(input?.perSoreSpot ?? fallback.perSoreSpot) || fallback.perSoreSpot;
  return {
    on: input?.on !== false,
    perSoreSpot: Math.min(10, Math.max(1, cap)),
    modelClass: input?.modelClass === 'sonnet' ? 'sonnet' : 'haiku',
  };
}

export async function saveSettings(input: TeamSettings, by: Requester): Promise<SettingsView> {
  if (!(await isJiraAdmin())) throw new UserError('Changing the settings needs a Jira admin.');
  const settings = sanitize(input);
  if (settings.incidentTypes.length + settings.incidentLabels.length === 0) {
    throw new UserError('Name at least one work type or one label that marks an incident.');
  }
  await writeTeamSettings(settings, by.accountId);
  // The threshold may have moved, so the copies in Jira are refreshed.
  await enqueue({ type: 'sweep' });
  return readSettingsView();
}
