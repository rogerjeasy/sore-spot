/**
 * Wikimedia, replayed: every Jira record of the world except the run-ins, which the loader
 * makes from their touches. Each description links its public source.
 */
import type { SampleIssue } from '../types';
import { WIKIMEDIA_INCIDENTS } from './wikimediaIncidents';
import { gerritChange, WIKIMEDIA_FOLLOW_UPS } from './wikimediaWork';

const FIX = ['incident-fix'];

/** The changes each report links that merged within 14 days: Sore Spot reads them as fixes. */
const FIXES: SampleIssue[] = [
  gerritChange({
    change: 488445,
    title: 'Move evaluation of wikimedia_trust/nets to puppet',
    createdOn: '2019-02-06',
    mergedOn: '2019-02-11',
    note: 'The change that set off the 2019-02-11 varnish incident. It was reverted at 17:02 UTC the same day; the files it changed are where the incident happened.',
    marks: FIX,
  }),
  gerritChange({
    change: 490612,
    title: 'HTTP availability alerts: Decrease retries to 1',
    createdOn: '2019-02-14',
    mergedOn: '2019-02-14',
    note: 'An actionable of the 2019-02-11 varnish incident: alert sooner on the failed check.',
    marks: FIX,
  }),
  gerritChange({
    change: 499289,
    title: 'Revert "gerrit: Disable jgit gc"',
    createdOn: '2019-03-26',
    mergedOn: '2019-03-28',
    note: 'The fix of the 2019-03-27 gerrit incident.',
    marks: FIX,
  }),
  gerritChange({
    change: 514005,
    title: 'vcl: temporarily block abusive User-Agent',
    createdOn: '2019-06-03',
    mergedOn: '2019-06-03',
    note: 'The fix of the 2019-06-03 eqiad port saturation incident.',
    marks: FIX,
  }),
  gerritChange({
    change: 562849,
    title: 'Revert "ATS: assign 8G instead of 2G to RAM caches on ats-be"',
    createdOn: '2020-01-08',
    mergedOn: '2020-01-08',
    note: 'Linked from the report of the 2020-01-08 mw-api incident.',
    marks: FIX,
  }),
  gerritChange({
    change: 563174,
    title: 'varnish: raise severity of child restart to critical',
    createdOn: '2020-01-09',
    mergedOn: '2020-01-09',
    note: 'An actionable of the 2020-01-08 mw-api incident. It changed modules/varnish/manifests/instance.pp, a file of the 2019-02-11 varnish incident, while T216140 was open.',
    marks: FIX,
  }),
  ...[
    [570129, 'upload VCL: maps: block Referer from twpkinfo.com'],
    [570140, 'maps: Only allow our canonical domains'],
    [570143, 'maps: allow for possibility of trailing slash on our referers'],
    [570147, 'maps block: improve matching of the Referer regex'],
  ].map(([change, title]) =>
    gerritChange({
      change: Number(change),
      title: String(title),
      createdOn: '2020-02-04',
      mergedOn: '2020-02-04',
      note: 'One of the four changes that blocked outside maps traffic in the 2020-02-04 maps incident. It changed the upload VCL while T224888, a follow-up of the 2019-06-03 port saturation incident, was open.',
      marks: FIX,
    }),
  ),
];

/** The change left for the visitor: real, and still in review on the replay day. */
const IN_REVIEW = gerritChange({
  change: 571697,
  title: 'vcl: simplify backend listing',
  createdOn: '2020-02-12',
  note: 'On the replay day this change was in review. In the public record it merged on 13 February 2020, the next day, and nobody was warned: Sore Spot did not exist. Here you check it and answer for it.',
});

export const WIKIMEDIA_ISSUES: SampleIssue[] = [
  ...WIKIMEDIA_INCIDENTS,
  ...WIKIMEDIA_FOLLOW_UPS,
  ...FIXES,
  IN_REVIEW,
];
