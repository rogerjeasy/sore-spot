/**
 * Everything that may be switched off on a site, said plainly with what to do about it
 * (description, 21.4: "a plain message for everything that is switched off").
 * Built only from what Sore Spot detects, so it is never a guess.
 */
import type { EffectiveSettings } from './settings';

export interface SwitchedOffNote {
  key: string;
  title: string;
  /** What Sore Spot does instead, and what someone can do. */
  line: string;
}

/** What Sore Spot knows of the site beyond its settings. */
export interface SiteExtras {
  pullRequestCheckPaired: boolean;
}

type Rule = (settings: EffectiveSettings, extras: SiteExtras) => SwitchedOffNote | undefined;

const deployments: Rule = ({ site, testPipelineOn }) => {
  if (site.hasDeploymentInfo) return undefined;
  return testPipelineOn
    ? {
        key: 'pipeline',
        title: 'No pipeline reports deployments to Jira here',
        line: 'A follow-up with code heals when a person records its production deployment by hand, on its panel. Connect a pipeline to Jira and Sore Spot reads its deployments instead.',
      }
    : {
        key: 'pipeline-off',
        title: 'No pipeline reports deployments to Jira here',
        line: 'So the owner of an incident confirms by hand when a follow-up is live. Connect a pipeline to Jira, and Sore Spot reads its deployments instead. Sample data can still record a deployment by hand.',
      };
};

const codeHost: Rule = ({ site }) =>
  site.hasCodeHost
    ? undefined
    : {
        key: 'code-host',
        title: 'No code host reports to Jira here',
        line: 'Sore Spot cannot see whether a follow-up has code, so it takes it to have code; the owner can say otherwise at review. Jira never lists the files a fix changed: the owner names them at review, or a coding agent with the repository reports them.',
      };

const services: Rule = ({ site }) =>
  site.affectedServicesField
    ? undefined
    : {
        key: 'services',
        title: 'Work is tied to a service by its component',
        line: 'This site has no affected-services field, so Sore Spot reads services from components. To have planned work noted before it starts, give the work item the component of the service the incident hit.',
      };

const drafting: Rule = ({ drafting: rules }) =>
  rules.on
    ? undefined
    : {
        key: 'drafting',
        title: 'Drafting by Forge’s model is off',
        line: 'The incident owner writes the words on the card. Everything else works the same. An admin can turn drafting on under Settings.',
      };

const digest: Rule = ({ weeklyDigest }) =>
  weeklyDigest
    ? undefined
    : {
        key: 'digest',
        title: 'The weekly summary is off',
        line: 'Nobody is sent a weekly summary. The Follow-ups page shows the same numbers at any time. An admin can turn it on under Settings.',
      };

/** Never detectable from inside the app, so always said. */
const OUTSIDE_AGENTS: SwitchedOffNote = {
  key: 'outside-agents',
  title: 'Outside coding agents need one admin step',
  line: 'Rovo agents on this site can use Sore Spot’s tools. A coding agent outside Atlassian reaches them through the Atlassian MCP server, which is off for each app until a site admin allows it in Atlassian Administration.',
};

const pullRequests: Rule = (_settings, { pullRequestCheckPaired }) =>
  pullRequestCheckPaired
    ? undefined
    : {
        key: 'pull-request-check',
        title: 'No pull request check is paired',
        line: 'Changes are checked by agents and on “Check a change”, and nothing holds a merge. A Jira admin can pair a code host, Bitbucket or GitHub, under Settings.',
      };

const RULES: Rule[] = [deployments, codeHost, services, drafting, digest, pullRequests];

export const switchedOffNotes = (
  settings: EffectiveSettings,
  extras: SiteExtras,
): SwitchedOffNote[] => [...RULES.flatMap((rule) => rule(settings, extras) ?? []), OUTSIDE_AGENTS];
