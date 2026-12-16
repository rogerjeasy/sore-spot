/**
 * What "Start here" says about each sample world: the button that loads it, what it is, and
 * the three steps, with the keys Jira gave its records on this site.
 */
import type { SampleWorldId } from './views/start';

export interface SampleWorldWords {
  /** The button that loads it. */
  load: string;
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
    about:
      'Five real incidents from Wikimedia’s public record, their real follow-ups, and the 86 real changes later made to the code they touched, by 17 people, replayed as of 12 February 2020. Sore Spot treats that day as today: ages and 30-day counts are as they stood then, and the dates on its screens move with it. Each Jira work item keeps the real dates and links to its public source. Card words are ours, summarised from each public report. People are not named, and nobody was asked anything then: the answers are yours to give. Not made or endorsed by Wikimedia.',
    tag: 'Public record, replayed',
    switchName: 'Public record: Wikimedia',
    agentNote:
      'Sample data: Wikimedia’s public incident record, replayed as of 12 February 2020. Each work item links to its public source.',
    board:
      'Open the board. The first row is T216140, labelled Low and open for a year. In that year 4 people changed the code it covers 36 times.',
    check: (changeKey) =>
      `Check a change. ${changeKey ?? 'A real change'}, in review that day, edits a file the varnish incident touched. Answer “Waiting”: in the real record it merged the next day, unwarned.`,
    deploy: (followUpKey) =>
      `Back on the board, open ${followUpKey ?? 'T216140'} and record a production deployment. In the real record it is still open, so this is a demo of what would happen when it ships: its sore spot heals, and the change you held is told to go ahead.`,
  },
  fernhill: {
    load: 'Load the invented company: Fernhill Tickets',
    about:
      'Fernhill Tickets is an invented company that sells tickets online. Its seven incidents, their follow-ups and five weeks of work that hit their code are created as real Jira records in one sample project, labelled as sample data on every screen.',
    tag: 'Sample data',
    switchName: 'Sample: Fernhill',
    agentNote: 'Sample data: Fernhill Tickets is an invented company.',
    board:
      'Open the board. The first row is a follow-up that has been open for months, labelled Low, with work waiting for it.',
    check: (changeKey) =>
      `Check a change. ${changeKey ?? 'A work item'} is about to change a file where no incident ever happened. Answer “Waiting”.`,
    deploy: (followUpKey) =>
      `Back on the board, open ${followUpKey ?? 'the first follow-up'} and record a production deployment. Two sore spots heal, and the waiting work is told to go ahead.`,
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
