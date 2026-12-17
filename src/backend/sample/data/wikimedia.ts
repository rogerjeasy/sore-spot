/**
 * Wikimedia, replayed: a sample world built only from Wikimedia's public incident record.
 * Five real incidents, their real follow-ups, and the real changes that ran into the code
 * they touched, replayed as of one real day, 12 February 2020.
 *
 * The loader moves that day to today and every other day with it, as for any sample world.
 * So the ages and 30-day counts on Sore Spot's screens are those of the replay day. Screens
 * say each stored date as the real day (src/shared/replay.ts), and a live event, such as a
 * deployment recorded today, as today. Every Jira description keeps the real dates and links.
 * Not made or endorsed by Wikimedia. People are not named.
 */
import { longDate } from '../dates';
import type { SampleWorld } from '../types';
import { WIKIMEDIA_ISSUES } from './wikimediaIssues';
import { FILE, REPLAY_DAY, REPOSITORY } from './wikimediaPlaces';
import { WIKIMEDIA_SORE_SPOTS } from './wikimediaSoreSpots';
import { WIKIMEDIA_TOUCHES } from './wikimediaTouches';

const AS_OF = longDate(REPLAY_DAY);

export const WIKIMEDIA: SampleWorld = {
  id: 'wikimedia',
  project: {
    name: 'Wikimedia public record, replayed (sample)',
    keys: ['WMR', 'WIKIR', 'WMREC', 'SSWMR'],
    description: `Sample data for Sore Spot: real incidents from Wikimedia's public record, replayed as of ${AS_OF}. Not made or endorsed by Wikimedia. Remove it from "Start here" in Sore Spot.`,
  },
  repository: REPOSITORY,
  storyToday: REPLAY_DAY,
  footer: () =>
    `Sample data for Sore Spot: Wikimedia's public incident record, replayed as of ${AS_OF}. Sore Spot counts days from that day as if it were today; the dates above are the real ones. Not made or endorsed by Wikimedia. People are not named.`,
  services: ['Gerrit', 'Maps', 'MediaWiki API', 'Network', 'Varnish'],
  files: Object.values(FILE),
  issues: WIKIMEDIA_ISSUES,
  soreSpots: WIKIMEDIA_SORE_SPOTS,
  touches: WIKIMEDIA_TOUCHES,
  firstCheck: { change: 'g571697', path: FILE.wikimediaVcl.path },
  checkExamples: [
    {
      change: 'g571697',
      path: FILE.wikimediaVcl.path,
      note: 'A real change, in review on the replay day. It edits a file the varnish incident touched, and T216140 is still open.',
      shippedNote:
        'A real change, in review on the replay day. It edits a file the varnish incident touched. T216140 shipped in this replay, so its sore spot has healed.',
    },
    {
      change: 'g571697',
      path: FILE.varnishInstance.path,
      note: 'The same change edits instance.pp too. Two incidents touched it: the varnish incident a year ago, and mw-api a month ago.',
    },
    {
      path: FILE.gerritConfig.path,
      note: 'No work item: a trial check. The Gerrit sore spot speaks, and nothing is counted.',
    },
    {
      path: FILE.uploadVcl.path,
      note: 'Its port saturation sore spot healed a week ago, when the alert change for T224888 merged. The maps incident of 4 February still holds the file.',
    },
  ],
  firstHeal: 't216140',
};
