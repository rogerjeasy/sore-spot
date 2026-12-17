/**
 * What "Start here" says about each sample world: the button that loads it, what it is, and
 * the three steps, with the keys Jira gave its records on this site.
 */
import type { CheckExample, SampleWorldId } from './views/start';

/** One step of the walk on Start here: a short title, one line, and the button that does it. */
export interface WalkStep {
  title: string;
  line: string;
  button: string;
}

/** What the steps need to know: the keys Jira gave, and whether the follow-up has shipped. */
export interface WalkState {
  change?: string;
  followUp?: string;
  /** The follow-up was deployed to production and its sore spot healed. */
  shipped?: boolean;
}

export interface SampleWorldWords {
  /** The button that loads it. */
  load: string;
  /** The section's title on Start here. */
  title: string;
  /** Its title when this site's own records come first and the sample is folded under them. */
  orTitle: string;
  /** What it is, in one or two lines. The full paragraph is folded under "About this data". */
  short: string;
  /**
   * The three steps, short, with the keys Jira gave its records on this site. Once the
   * follow-up has shipped they say so, rather than what was true before it did.
   */
  walk: (state: WalkState) => [WalkStep, WalkStep, WalkStep];
  /** What it is, in one paragraph. */
  about: string;
  /** The tag on its section, beside "Sample data" elsewhere. */
  tag: string;
  /** Its name on the board's switch between this site's records and the sample's. */
  switchName: string;
  /** What an agent is told about records from this world, in one sentence. */
  agentNote: string;
  board: string;
  check: (changeKey?: string) => string;
  deploy: (followUpKey?: string) => string;
}

/** The order the choices are offered in: Wikimedia’s public record first. */
export const SAMPLE_WORLD_ORDER: readonly SampleWorldId[] = ['wikimedia', 'fernhill'];

export const SAMPLE_WORLD_WORDS: Readonly<Record<SampleWorldId, SampleWorldWords>> = {
  wikimedia: {
    load: 'Load Wikimedia’s public record',
    title: 'Try it on Wikimedia’s public record',
    orTitle: 'Or try it on Wikimedia’s public record',
    short:
      'Five real Wikimedia incidents, their real follow-ups and the 86 changes later made to their code, replayed as of 12 February 2020.',
    walk: ({ change, followUp, shipped }) => [
      {
        title: 'See what ranks first',
        line: shipped
          ? 'T216140 shipped in this replay: its sore spot healed. See what ranks first now.'
          : 'T216140 is first on Follow-ups: labelled Low, open almost a year, far past its target.',
        button: 'Open Follow-ups',
      },
      {
        title: 'Check a change',
        line: shipped
          ? `${change ?? 'A real change'} edits a file the varnish incident touched. Its sore spot has healed: see what is still said about the file.`
          : `${change ?? 'A real change'} edits a file the varnish incident touched. Answer “Waiting”.`,
        button: change ? `Check ${change}` : 'Check a change',
      },
      shipped
        ? {
            title: 'See what shipping changed',
            line: `${followUp ?? 'T216140'} was deployed to production in this replay: a demo, as it is still open in the public record. Its sore spot healed, and work held for it was told to go ahead.`,
            button: followUp ? `Open ${followUp}` : 'Open the follow-up',
          }
        : {
            title: 'Ship the follow-up',
            line: `Record a production deployment on ${followUp ?? 'T216140'}: a demo, as it is still open in the public record. The sore spot heals.`,
            button: followUp ? `Open ${followUp}` : 'Open the follow-up',
          },
    ],
    about:
      'Five real incidents from Wikimedia’s public record, their real follow-ups, and the 86 real changes later made to the code they touched, by 17 people, replayed as of 12 February 2020. Sore Spot treats that day as today: ages and 30-day counts are as they stood then. Dates show the real day, and what you do now is dated today. Each Jira work item keeps the real dates and links to its public source. Card words are ours, summarised from each public report. People are not named, and nobody was asked anything then: the answers are yours to give. Not made or endorsed by Wikimedia.',
    tag: 'Wikimedia’s public record, replayed',
    switchName: 'Wikimedia’s public record',
    agentNote:
      'Sample data: Wikimedia’s public incident record, replayed as of 12 February 2020. Each work item links to its public source.',
    board:
      'Open Follow-ups. The first row is T216140, labelled Low and open for a year. In that year 4 people changed the code it covers 36 times.',
    check: (changeKey) =>
      `Check a change. ${changeKey ?? 'A real change'}, in review that day, edits a file the varnish incident touched. Answer “Waiting”: in the public record it merged the next day, unwarned.`,
    deploy: (followUpKey) =>
      `Back on Follow-ups, open ${followUpKey ?? 'T216140'} and record a production deployment. In the public record it is still open, so this is a demo of what would happen when it ships: its sore spot heals, and the change you held is told to go ahead.`,
  },
  fernhill: {
    load: 'Load the invented company: Fernhill Tickets',
    title: 'Try it on Fernhill Tickets, an invented company',
    orTitle: 'Or try it on Fernhill Tickets, an invented company',
    short:
      'Seven invented incidents, their follow-ups and five weeks of work that hit their code, made as real Jira records.',
    walk: ({ change, followUp, shipped }) => [
      {
        title: 'See what ranks first',
        line: shipped
          ? `${followUp ?? 'The first follow-up'} shipped: two sore spots healed. See what ranks first now.`
          : 'The first row has been open for months, labelled Low, with work waiting for it.',
        button: 'Open Follow-ups',
      },
      {
        title: 'Check a change',
        line: `${change ?? 'A work item'} changes a file that repeats the payment incident’s unsafe retry, though no incident happened in that file. Answer “Waiting”.`,
        button: change ? `Check ${change}` : 'Check a change',
      },
      shipped
        ? {
            title: 'See what shipping changed',
            line: `${followUp ?? 'The first follow-up'} was deployed to production. Two sore spots healed, and work held for it was told to go ahead.`,
            button: followUp ? `Open ${followUp}` : 'Open the follow-up',
          }
        : {
            title: 'Ship the follow-up',
            line: `Record a production deployment on ${followUp ?? 'the first follow-up'}. Two sore spots heal.`,
            button: followUp ? `Open ${followUp}` : 'Open the follow-up',
          },
    ],
    about:
      'Fernhill Tickets is an invented company that sells tickets online. Its seven incidents, their follow-ups and five weeks of work that hit their code are created as real Jira records in one sample project, labelled as sample data on every screen.',
    tag: 'Sample data',
    switchName: 'Sample: Fernhill',
    agentNote: 'Sample data: Fernhill Tickets is an invented company.',
    board:
      'Open Follow-ups. The first row is a follow-up that has been open for months, labelled Low, with work waiting for it.',
    check: (changeKey) =>
      `Check a change. ${changeKey ?? 'A work item'} is about to change a file where no incident ever happened. Answer “Waiting”.`,
    deploy: (followUpKey) =>
      `Back on Follow-ups, open ${followUpKey ?? 'the first follow-up'} and record a production deployment. Two sore spots heal, and the waiting work is told to go ahead.`,
  },
};

/** A sample status written before there were two worlds is Fernhill's. */
export const wordsOfWorld = (world: SampleWorldId | undefined): SampleWorldWords =>
  SAMPLE_WORLD_WORDS[world ?? 'fernhill'];

/** Said when the loaded world is not known, such as after the sample was removed. */
const UNNAMED_SAMPLE_NOTE = 'Sample data, not this site’s own records.';

/** The one sentence an agent is told about sample records: which world they belong to. */
export const sampleNoteOf = (world: SampleWorldId | undefined): string =>
  world ? SAMPLE_WORLD_WORDS[world].agentNote : UNNAMED_SAMPLE_NOTE;

/**
 * What a ready-made check says once the sample's follow-up has shipped: its own words for
 * then when it has them. A sample loaded before examples carried them says nothing stale
 * either: its one line that called the follow-up still open is said as it now stands.
 */
export function exampleNote(example: CheckExample, shipped: boolean): string {
  if (!shipped) return example.note;
  if (example.shippedNote) return example.shippedNote;
  return example.note.replace(
    /, and (T\d+) is still open\.$/,
    '. $1 shipped in this replay, so its sore spot has healed.',
  );
}

/** The file's own name, without the folders above it. */
const fileName = (path: string): string => path.split('/').pop() ?? path;

/**
 * A file name's leading parts, shortest first: "wikimedia_vcl.pp" gives "wikimedia",
 * "wikimedia_vcl", then "wikimedia_vcl.pp".
 */
const leadingParts = (path: string): string[] => {
  const name = fileName(path);
  const cuts = [...name.matchAll(/[._-]/g)].map((match) => match.index ?? 0).filter(Boolean);
  return [...cuts.map((cut) => name.slice(0, cut)), name];
};

/**
 * The button on each ready-made check: one verb, "Check", and the shortest leading part of its
 * file that no other example shares ("Check wikimedia", "Check instance"). The whole file
 * name, the change and whether it is counted are beside the button, so the label stays short
 * enough never to be cut off in its column.
 */
export function exampleButtons(examples: readonly CheckExample[]): string[] {
  const parts = examples.map((example) => leadingParts(example.path));
  return parts.map((mine, index) => {
    const others = parts.filter((_, other) => other !== index);
    const unique = mine.find((part) => others.every((theirs) => !theirs.includes(part)));
    return `Check ${unique ?? mine[mine.length - 1] ?? 'it'}`;
  });
}
