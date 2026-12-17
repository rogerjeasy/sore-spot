/**
 * The vocabulary of Sore Spot. Every layer imports these and nothing else defines them.
 * Product words mean what section 6.3 of the description says.
 */

/**
 * A sore spot's state is always its latest transition. There is no other state field.
 * Accepted: a declined follow-up's risk is accepted by a named person until a review date.
 * Retired: the code is gone or rewritten, and a named person retired it with a reason.
 */
export const SORE_SPOT_STATES = ['proposed', 'open', 'healed', 'accepted', 'retired'] as const;
export type SoreSpotState = (typeof SORE_SPOT_STATES)[number];

/** Healed and retired sore spots are silent. Only the others are matched by a check. */
export const isSilent = (state: SoreSpotState): boolean =>
  state === 'healed' || state === 'retired';

/** Real and sample records never mix in a count. */
export type World = 'real' | 'sample';

/** A world named by a screen or a saved setting: only the two worlds there are, anything else is none. */
export const asWorld = (value: unknown): World | undefined =>
  value === 'real' || value === 'sample' ? value : undefined;

/** Who may read a sore spot's story. */
export type Audience = 'shared' | 'limited';

/**
 * follow_up_fix: "this change is the follow-up's own fix", the quick answer of a sore spot's own
 * approved follow-up, and only of it. Recorded like the others; it is not "plan changed".
 */
export const ANSWER_KINDS = ['not_affected', 'plan_changed', 'waiting', 'follow_up_fix'] as const;
export type AnswerKind = (typeof ANSWER_KINDS)[number];

/** The answers a card offers: the three, and on its own follow-up's change, the fix first. */
export const answerChoices = (cure: boolean | undefined): readonly AnswerKind[] =>
  cure
    ? ['follow_up_fix', 'not_affected', 'plan_changed']
    : ['not_affected', 'plan_changed', 'waiting'];

/** Identity follows from the surface, never from what a request says about itself. */
export type ActorKind = 'person' | 'agent';

export interface Actor {
  kind: ActorKind;
  /** The person, or the person an agent works for. Absent when nobody is known. */
  accountId?: string;
  /**
   * Someone a code host names who is not an Atlassian account, such as "github:octocat". Only
   * a salted hash of it is kept, to count distinct people; it is never shown.
   */
  externalId?: string;
}

/**
 * repo: a whole repository, with no file, read from a deployment's change record. Like a
 * service, a match on it alone is a note for planning: shown, never counted.
 */
export type FootprintKind = 'service' | 'file' | 'rhyme' | 'repo';
export type EntryStatus = 'proposed' | 'approved' | 'removed';
/**
 * pull_request: a merged pull request that named the incident, or its fix, changed the file.
 * deployment: a change record linked to the fix or a follow-up named the repository.
 */
export type EntrySource = 'records' | 'owner' | 'sample' | 'agent' | 'pull_request' | 'deployment';

/** What a linked work item is to a sore spot. "possible" waits for the owner to say. */
/** proof: the test or check that shows the cure works. It never decides healing. */
export type WorkRoleKind = 'fix' | 'follow_up' | 'cleanup' | 'proof' | 'possible' | 'other';

/** The owner may state that a follow-up will never have code, for example a runbook change. */
export type CodeStatement = 'unknown' | 'has_code' | 'no_code';

/**
 * How far an agent may go alone in sore code. "hands_off": the agent may not change the
 * code at all until the follow-up ships, and gives the work to a person.
 */
export type AgentLine = 'tell' | 'confirm' | 'hands_off';

/** The results of a check, for the change as a whole. Hands off: an agent must stop here. */
export type CheckOutcome = 'nothing' | 'note' | 'answer_needed' | 'waiting' | 'cure' | 'hands_off';

/** The three forms in which a card may be drawn. */
export type CardForm = 'full' | 'restricted' | 'note';

/** What a check asks of whoever is making the change. */
export type Asked = 'nothing' | 'answer' | 'answer_with_confirmation' | 'person_only';

/**
 * Evidence of deployment, by name (architecture, section 7.4).
 * E1: Jira's search says so. E3: Sore Spot's own record of a deployment it submitted.
 * E4: the incident owner confirms. "history": done before Sore Spot was installed.
 * E5: a Jira Service Management change record, linked through "Deployments", that reached
 * production and is done.
 * E6: a pipeline reported a production deployment through the paired bridge, such as a GitHub
 * Actions run. Sore Spot wrote it into Jira's deployment records; the history names the run.
 */
export type EvidenceKind = 'E1' | 'E2' | 'E3' | 'E4' | 'E5' | 'E6' | 'history';
export type DeploymentState = 'successful' | 'rolled_back';
/**
 * What a piece of evidence says. "elsewhere" is a change record that deployed only to Test or
 * Staging: it is evidence that the work is not yet in production, and never counts. "unclear"
 * is a change record that reached production but cannot show it shipped the finished work: Jira
 * gives it no date, or its date came long before the follow-up was Done. It never counts on its
 * own; the follow-up's owner confirms the fix is live.
 */
export type EvidenceState = DeploymentState | 'elsewhere' | 'unclear';

/** Jira's three status categories, which is all the lifecycle rule needs of a status. */
export type StatusCategory = 'todo' | 'in_progress' | 'done';

/**
 * Where a touch or an answer came from. history: a past commit, read from the repository's git
 * history by the GitHub Action's backfill.
 */
export type Surface = 'check_screen' | 'panel' | 'tool' | 'sample' | 'pull_request' | 'history';

/** How a sore spot came to exist. */
export type Origin = 'event' | 'scan' | 'sample' | 'form';

export const DAY_MS = 86_400_000;
/** The window pressure counts over. */
export const PRESSURE_WINDOW_DAYS = 30;
/** A check never returns more cards than this; the rest are a count. */
export const MAX_CARDS = 3;

/**
 * A file a coding agent, or a merged pull request, reported as changed by the fix, still
 * waiting for the owner.
 */
export const isReportedFile = (place: { source: string; status: string }): boolean =>
  (place.source === 'agent' || place.source === 'pull_request') && place.status === 'proposed';
