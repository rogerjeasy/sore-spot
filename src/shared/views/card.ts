/**
 * The check's contract (architecture, section 8.1). Every surface receives this same
 * structure; a surface decides only how much of it to draw.
 */
import type {
  ActorKind,
  AnswerKind,
  Asked,
  CardForm,
  CheckOutcome,
  FootprintKind,
  SoreSpotState,
  World,
} from '../domain';
import type { SampleWorldId } from './start';

/** A pointer to a Jira work item, safe to show to the card's audience. */
export interface WorkItemRef {
  id: string;
  key: string;
  title: string;
}

export interface PersonRef {
  accountId?: string;
  /** Set when the person is not a real account (sample data), or was resolved for display. */
  name?: string;
}

/** One place of the footprint that the change touched. */
export interface MatchedPlace {
  entryId: string;
  kind: FootprintKind;
  /** A file path, or a service name. */
  place: string;
  label?: string;
}

/** A follow-up as a card shows it: its state, its age, its owner, its pressure in one line. */
export interface FollowUpLine extends WorkItemRef {
  done: boolean;
  declined: boolean;
  ageDays: number;
  /** Done in Jira and not yet deployed to production: its sore spot stays open. */
  doneInJira?: boolean;
  owner?: PersonRef;
  runInto: number;
  waiting: number;
  /** How a done follow-up counted: "deployed 2 July", or "recorded by hand by ...". */
  evidenceLine?: string;
}

export interface WhyHere {
  placeLabel: string;
  reason: string;
  addedBy: PersonRef;
  addedAt: string;
}

export interface RelatedIncident {
  key: string;
  title: string;
  occurredAt: string;
}

/** An earlier incident on the same code, whose sore spot had healed: its cure did not hold. */
export interface HealedBefore extends RelatedIncident {
  healedAt: string;
  /** The places the two incidents share. */
  paths: string[];
}

/** The approved words and the records around them. Absent on a restricted card. */
export interface CardStory {
  incident: WorkItemRef & { occurredAt: string };
  /** Absent on the note of a proposed sore spot: nobody has approved any words yet. */
  whatHappened?: string;
  watchFor?: string;
  whyHere?: WhyHere;
  stopgap?: string;
  stillOpen: FollowUpLine[];
  done: FollowUpLine[];
  also: RelatedIncident[];
  owner?: PersonRef;
  approvedBy?: PersonRef;
  approvedAt?: string;
  fix?: WorkItemRef;
  /** No file was named: the sore spot sits on the affected services only. */
  servicesOnly: boolean;
  /** A named person accepted the risk until this date. The card asks for nothing until then. */
  accepted?: { until: string; by?: PersonRef };
  /** This code healed once before, after an earlier incident, and was hurt again. */
  healedBefore?: HealedBefore;
  /** Follow-ups the person looking may not open in Jira: counted here, never named. */
  hiddenFollowUps?: number;
}

export interface AnswerView {
  id: string;
  kind: AnswerKind;
  line: string;
  by: PersonRef;
  actorKind: ActorKind;
  at: string;
  /** True when the line for agents says a person must confirm, and nobody has yet. */
  unconfirmed: boolean;
  confirmedBy?: PersonRef;
  /** When the person confirmed it. */
  confirmedAt?: string;
  waitingFor?: WorkItemRef;
  workItem?: WorkItemRef;
  /** What the answer was given for, for whoever confirms it: "Covers: a.pp". */
  covers?: string;
  /** The pull request it was given for, "owner/name#12": a confirmation keeps it. */
  pullRequest?: string;
  /**
   * A person confirmed it at an older head of that pull request, which waits now at this one:
   * it may be confirmed again here, at this head.
   */
  confirmAgainAt?: string;
  /** On a restricted card, only that it is bound to one, so no choice is asked; never which. */
  boundToPullRequest?: boolean;
}

export interface CardView {
  soreSpotId: string;
  state: SoreSpotState;
  form: CardForm;
  world: World;
  /** True when the change touches this sore spot only through a same-cause place. */
  sameCause: boolean;
  places: MatchedPlace[];
  /** The team to ask. Present on every form of the card. */
  team: string;
  asked: Asked;
  /** The change is this sore spot's own approved follow-up: "the follow-up's fix" may answer. */
  cure?: boolean;
  /** The change's answer was given for fewer places than it touches now: it is asked again. */
  answerOutgrown?: boolean;
  /** Its answer was given for another pull request of the same work item: asked again. */
  answerOtherPullRequest?: boolean;
  /** Its answer was given while no pull request waited: a pull request's check asks again. */
  answerNoPullRequest?: boolean;
  /**
   * New commits since its answer was confirmed, on an agent's pull request or for an agent's
   * answer or one that needed a person's confirmation: asked again.
   */
  answerNewCommits?: boolean;
  /**
   * What this card matches, which an answer to it is given for: opaque ids, sent back with the
   * answer, and on the full card their names (file paths or services).
   */
  covers?: { entryIds: string[]; names?: string[] };
  story?: CardStory;
  currentAnswer?: AnswerView;
  /**
   * On a card withheld only because the pull request is in a public repository: the files that
   * matched, already public there, and each unfinished follow-up's key and status. No title.
   */
  inPublic?: PublicCardFacts;
}

export interface PublicCardFacts {
  files: string[];
  followUps: Array<{ key: string; doneInJira: boolean }>;
  /** Unfinished follow-ups not named in public: one with a security level, or unread. */
  unnamedFollowUps?: number;
}

/** A follow-up that counted toward a healing: "FERN-15", "deployed to production (sample data)". */
export interface ShippedFollowUp {
  key: string;
  /** How it counted, with the record it rests on, as a phrase after "was". */
  how: string;
  /** When it came to count: its deployment, or the day it was done. */
  at?: string;
}

/**
 * A sore spot on these places that healed recently: silent, asking nothing, and named so that
 * whoever does the cleanup sees that the fix shipped and what may now go.
 */
export interface HealedNote {
  soreSpotId: string;
  /** Full or restricted, by the same audience rule as a card. */
  form: CardForm;
  /** The team to ask. Present on every form. */
  team: string;
  /** Absent on the restricted form. */
  story?: {
    incident: RelatedIncident;
    healedAt: string;
    /** How each follow-up counted, oldest first: the last one's finish completed the healing. */
    shipped: ShippedFollowUp[];
    stopgap?: string;
    /** The cleanup task, once a person has asked Sore Spot to open it. */
    cleanup?: WorkItemRef;
  };
}

/**
 * A waiting pull request to choose: the value is a token only the server reads, the label its
 * name, or "Pull request 1" for a viewer shown only restricted cards.
 */
export interface PullRequestOption {
  value: string;
  label: string;
}

export interface CheckResult {
  outcome: CheckOutcome;
  cards: CardView[];
  /** Sore spots that matched beyond the cards shown. */
  moreCount: number;
  /** Nothing was recorded: no work item was named, or this is a preview. */
  rehearsal: boolean;
  matchedByPathOnly: boolean;
  /** A bare repository name matched more than one owner's repository: all are shown. */
  ambiguousRepository?: boolean;
  workItem?: WorkItemRef;
  /** Set when the change is itself a follow-up. */
  cureFor?: WorkItemRef[];
  /**
   * The sore spots this change is a follow-up of. Only their cards ask nothing because of the
   * cure; every other card is judged as on any change and stays answerable.
   */
  curedSoreSpots?: string[];
  waitingFor?: WorkItemRef;
  /** Healed sore spots on the same places. They change nothing in the outcome. */
  healed?: HealedNote[];
  /** Set when the matched records are sample data: which sample world they belong to. */
  sample?: { world?: SampleWorldId };
  /**
   * On a screen, when several pull requests of the work item wait for an answer: an answer or
   * a confirmation names the one it is for. The server takes only one of these.
   */
  pullRequestChoices?: PullRequestOption[];
  /** On a screen with a full card: the head commit each waiting pull request is at, to show. */
  waitingHeads?: Record<string, string>;
  /** On a screen: a token per waiting pull request and head, sent back with an answer. */
  waitingTokens?: string[];
}
