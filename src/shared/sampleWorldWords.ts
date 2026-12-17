/**
 * What "Start here" says about each sample world: the button that loads it, what it is, and
 * the three steps, with the keys Jira gave its records on this site.
 */
import type { SampleWorldId } from './views/start';

/** One step of the walk on Start here: a short title, one line, and the button that does it. */
export interface WalkStep {
  title: string;
  line: string;
  button: string;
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
  /** The three steps, short, with the keys Jira gave its records on this site. */
  walk: (keys: { change?: string; followUp?: string }) => [WalkStep, WalkStep, WalkStep];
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

/** The order the choices are offered in: the real record first. */
export const SAMPLE_WORLD_ORDER: readonly SampleWorldId[] = ['wikimedia', 'fernhill'];

export const SAMPLE_WORLD_WORDS: Readonly<Record<SampleWorldId, SampleWorldWords>> = {
  wikimedia: {
    load: 'Load the real public record: Wikimedia',
    title: 'Try it on Wikimedia’s real record',
    orTitle: 'Or try it on Wikimedia’s public record',
    short:
      'Five real Wikimedia incidents, their real follow-ups and the 86 changes later made to their code, replayed as of 12 February 2020.',
    walk: ({ change, followUp }) => [
      {
        title: 'See what ranks first',
        line: 'T216140 is first on Follow-ups: labelled Low, open almost a year, far past its target.',
        button: 'Open Follow-ups',
      },
      {
        title: 'Check a change',
        line: `${change ?? 'A real change'} edits a file the varnish incident touched. Answer “Waiting”.`,
        button: change ? `Check ${change}` : 'Check a change',
      },
      {
        title: 'Ship the follow-up',
        line: `Record a production deployment on ${followUp ?? 'T216140'}: a demo, as it is still open in the real record. The sore spot heals.`,
        button: followUp ? `Open ${followUp}` : 'Open the follow-up',
      },
    ],
    about:
      'Five real incidents from Wikimedia’s public record, their real follow-ups, and the 86 real changes later made to the code they touched, by 17 people, replayed as of 12 February 2020. Sore Spot treats that day as today: ages and 30-day counts are as they stood then. Dates show the real day, and what you do now is dated today. Each Jira work item keeps the real dates and links to its public source. Card words are ours, summarised from each public report. People are not named, and nobody was asked anything then: the answers are yours to give. Not made or endorsed by Wikimedia.',
    tag: 'Public record, replayed',
    switchName: 'Public record: Wikimedia',
    agentNote:
      'Sample data: Wikimedia’s public incident record, replayed as of 12 February 2020. Each work item links to its public source.',
    board:
      'Open Follow-ups. The first row is T216140, labelled Low and open for a year. In that year 4 people changed the code it covers 36 times.',
    check: (changeKey) =>
      `Check a change. ${changeKey ?? 'A real change'}, in review that day, edits a file the varnish incident touched. Answer “Waiting”: in the real record it merged the next day, unwarned.`,
    deploy: (followUpKey) =>
      `Back on Follow-ups, open ${followUpKey ?? 'T216140'} and record a production deployment. In the real record it is still open, so this is a demo of what would happen when it ships: its sore spot heals, and the change you held is told to go ahead.`,
  },
  fernhill: {
    load: 'Load the invented company: Fernhill Tickets',
    title: 'Try it on Fernhill Tickets, an invented company',
    orTitle: 'Or try it on Fernhill Tickets, an invented company',
    short:
      'Seven invented incidents, their follow-ups and five weeks of work that hit their code, made as real Jira records.',
    walk: ({ change, followUp }) => [
      {
        title: 'See what ranks first',
        line: 'The first row has been open for months, labelled Low, with work waiting for it.',
        button: 'Open Follow-ups',
      },
      {
        title: 'Check a change',
        line: `${change ?? 'A work item'} changes a file that repeats the payment incident’s unsafe retry, though no incident happened in that file. Answer “Waiting”.`,
        button: change ? `Check ${change}` : 'Check a change',
      },
      {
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
