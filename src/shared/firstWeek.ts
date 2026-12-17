/**
 * The first week on a real site, as five steps on Start here. Each ticks itself from the
 * records, never from clicks: the scan, a pairing, files proposed by backfill, files approved,
 * and an agent's first check. Each step has one action.
 */
import { plural } from './format';

export interface FirstWeekFacts {
  scan: { status: 'never' | 'running' | 'done' | 'failed'; incidentsFound: number };
  /** Proposals of files waiting for this viewer, on incidents they may edit. */
  proposalsWaiting: number;
  /** Proposed files (from a pull request, backfill or an agent) a person approved. */
  filesApproved: number;
  /** A GitHub repository or Bitbucket workspace is paired. */
  paired: boolean;
  /** Backfill proposed files, or counted past commits, on this site. */
  backfillRan: boolean;
  /** A coding agent checked a change, or reported files, on this site. */
  agentUsed: boolean;
}

/** What a step's one button or link does. */
export type FirstWeekAction = 'scan' | 'pairing' | 'proposals' | 'agents';

export interface FirstWeekStep {
  id: 'scan' | 'pair' | 'backfill' | 'review' | 'agents';
  title: string;
  /** One line: what doing it gives, or how. */
  detail: string;
  done: boolean;
  action: FirstWeekAction;
  /** The button's words. */
  button: string;
}

function scanStep({ scan }: FirstWeekFacts): FirstWeekStep {
  const done = scan.status === 'done';
  const state = done
    ? `done: ${scan.incidentsFound} found`
    : scan.status === 'running' || scan.status === 'never'
      ? 'reading now'
      : 'it could not be read: read again';
  return {
    id: 'scan',
    title: `Scan your incidents (${state})`,
    detail: 'Sore Spot reads resolved incidents with linked work, as the app.',
    done,
    action: 'scan',
    button: 'Read again',
  };
}

function reviewStep(facts: FirstWeekFacts): FirstWeekStep {
  const waiting = facts.proposalsWaiting;
  const done = waiting === 0 && facts.filesApproved > 0;
  const state =
    waiting > 0
      ? `${waiting} waiting`
      : done
        ? `done: ${facts.filesApproved} approved`
        : 'none proposed yet';
  return {
    id: 'review',
    title: `Approve each fix’s files (${state})`,
    detail: 'A file counts hits only once a person approves it.',
    done,
    action: 'proposals',
    button: 'Approve them',
  };
}

const marked = (title: string, done: boolean, said = 'done'): string =>
  done ? `${title} (${said})` : title;

/** The five steps, in the order they unlock each other. */
export function firstWeekSteps(facts: FirstWeekFacts): FirstWeekStep[] {
  return [
    scanStep(facts),
    {
      id: 'pair',
      title: marked('Pair GitHub or Bitbucket', facts.paired),
      detail: 'Merged pull requests then propose the files each fix changed.',
      done: facts.paired,
      action: 'pairing',
      button: 'Pair in Settings',
    },
    {
      id: 'backfill',
      title: marked('Run backfill once', facts.backfillRan),
      detail:
        'On GitHub, Actions → Sore Spot backfill → Run workflow. Past commits propose each fix’s files and count as hits.',
      done: facts.backfillRan,
      action: 'pairing',
      button: 'Open Settings',
    },
    reviewStep(facts),
    {
      id: 'agents',
      title: marked(
        'Turn on coding-agent tools',
        facts.agentUsed,
        'done: an agent has checked a change',
      ),
      detail:
        'A site admin turns them on at admin.atlassian.com → Apps → Sites → this site → Connected apps → Sore Spot → Tools.',
      done: facts.agentUsed,
      action: 'agents',
      button: 'Open admin.atlassian.com',
    },
  ];
}

/** Shown on a site whose scan found something, until every step is done. */
export const showFirstWeek = (facts: FirstWeekFacts): boolean =>
  facts.scan.incidentsFound > 0 && firstWeekSteps(facts).some((step) => !step.done);

/** "2 of 5 done", for the list's heading. */
export const firstWeekProgress = (steps: readonly FirstWeekStep[]): string =>
  `${steps.filter((step) => step.done).length} of ${plural(steps.length, 'step')} done`;
