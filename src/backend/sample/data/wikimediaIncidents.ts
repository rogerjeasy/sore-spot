/**
 * Wikimedia, replayed: the five incidents, as Jira records. Titles, days and what happened
 * come from each public report; the report is linked from every description.
 */
import { SAMPLE_LABEL as SAMPLE } from '../../keys';
import { longDate } from '../dates';
import type { SampleIssue } from '../types';
import { wikitechLink } from './wikimediaPlaces';

/**
 * Wikimedia's reports of that time give no priority. Sore Spot needs one: it asks for an
 * answer only at the two highest. Each incident says which it was given, and why.
 */
const priorityLine = (priority: string, why: string): string =>
  `Priority: the public record gives none. It is ${priority} here because ${why}.`;

interface IncidentFacts {
  ref: string;
  page: string;
  title: string;
  services: string[];
  priority: string;
  why: string;
  on: string;
  story: string[];
}

const incident = ({ ref, page, title, services, priority, why, on, story }: IncidentFacts) => ({
  ref,
  storyKey: `Incidents/${page}`,
  title,
  kind: 'incident' as const,
  status: 'done' as const,
  labels: ['incident', SAMPLE],
  services,
  priority,
  createdOn: on,
  doneOn: on,
  description: [
    `A real incident on ${longDate(on)}, from Wikimedia's public record.`,
    ...story,
    priorityLine(priority, why),
    `Incident report: ${wikitechLink(page)}`,
  ].join('\n'),
});

export const WIKIMEDIA_INCIDENTS: SampleIssue[] = [
  incident({
    ref: 'varnish',
    page: '2019-02-11 varnish',
    title: 'Varnish redirected every upload and maps request (real date: 11 February 2019)',
    services: ['Varnish'],
    priority: 'High',
    why: 'users could not load media',
    on: '2019-02-11',
    story: [
      'From the report: a change to the Varnish caches, Gerrit 488445, left two trusted-network lists empty on cache_upload. The caches stopped trusting the TLS proxy’s header and redirected every request, so upload.wikimedia.org and maps.wikimedia.org were mostly unreachable. The report’s timeline runs from 16:43 to 17:12 UTC.',
      'Its files are those of the two changes the report links: Gerrit 488445, the change that set it off, reverted the same day, and Gerrit 490612, an alerting change from its actionables.',
    ],
  }),
  incident({
    ref: 'gerrit',
    page: '2019-03-27 gerrit',
    title: 'Gerrit stopped responding and was restarted (real date: 27 March 2019)',
    services: ['Gerrit'],
    priority: 'Medium',
    why: 'Gerrit was down for about twelve minutes, with slow days before',
    on: '2019-03-27',
    story: [
      'From the report: Gerrit’s CPU use had been higher than usual for about a week, possibly because git gc had been disabled. Users reported it down at 18:39 UTC; it was restarted and recovered at 18:51. The fix, Gerrit 499289, turned jgit gc back on.',
    ],
  }),
  incident({
    ref: 'portSaturation',
    page: '2019-06-03 eqiad-port-saturation',
    title: 'One client saturated a router port in eqiad (real date: 3 June 2019)',
    services: ['Network', 'Varnish'],
    priority: 'Medium',
    why: 'the report found no user-facing impact',
    on: '2019-06-03',
    story: [
      'From the report: one client in AWS, requesting media with the User-Agent “python-requests”, pushed an outbound port on cr2-eqiad past 80%. Gerrit 514005 blocked that User-Agent in the upload VCL.',
      'A third task from its actionables, T224891, was closed as a duplicate. Like the replay study, this replay leaves it out.',
    ],
  }),
  incident({
    ref: 'mwApi',
    page: '2020-01-08 mw-api',
    title:
      'Server errors in every data centre after a MediaWiki config change (real date: 8 January 2020)',
    services: ['MediaWiki API', 'Varnish'],
    priority: 'High',
    why: 'users in every data centre got server errors',
    on: '2020-01-08',
    story: [
      'From the report: a MediaWiki configuration change made EventBus use TLS for eventgate-analytics. Requests from the application servers timed out, users got server errors in every data centre, and half the Varnish frontends in esams crashed for lack of memory.',
      'Its files in operations/puppet are those of Gerrit 562849 and 563174. The change that set it off, 562840, is in operations/mediawiki-config, another repository, and is left out.',
    ],
  }),
  incident({
    ref: 'maps',
    page: '2020-02-04 maps',
    title:
      'Maps servers ran out of CPU and outside sites were blocked (real date: 4 February 2020)',
    services: ['Maps'],
    priority: 'High',
    why: 'about 1.44 million errors were served to maps users',
    on: '2020-02-04',
    story: [
      'From the report: maps servers saturated their CPU, likely in the fallout of a MediaWiki API outage. To restore service for Wikimedia projects, maps requests from other sites were blocked in the upload VCL: Gerrit 570129, 570140, 570143 and 570147.',
    ],
  }),
];
