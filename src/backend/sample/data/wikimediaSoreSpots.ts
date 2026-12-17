/**
 * Wikimedia, replayed: the five sore spots, as they stood on the replay day. The words on
 * each card are ours, summarised from the public report: nobody at Wikimedia wrote or
 * approved them, and the owner is not named.
 */
import type { SampleRole, SampleSoreSpot } from '../types';
import type { WikimediaIncident } from './wikimediaPlaces';
import { FILE, FILES_OF } from './wikimediaPlaces';

const OWNER = 'Owner not named';
const merged = (change: number): string =>
  `Public record: Gerrit ${change} merged to operations/puppet production`;
const fix = (change: number): SampleRole => ({ ref: `g${change}`, role: 'fix' });
const followUp = (task: string, deployed?: { on: string; change: number }): SampleRole => ({
  ref: task.toLowerCase(),
  role: 'follow_up',
  ...(deployed ? { deployedOn: deployed.on, deployedHow: merged(deployed.change) } : {}),
});

/** One incident's sore spot. Its card speaks from the day of the incident. */
const soreSpot = (
  incident: WikimediaIncident,
  facts: Omit<SampleSoreSpot, 'incident' | 'owner' | 'audience' | 'files' | 'rhymes'>,
): SampleSoreSpot => ({
  incident,
  owner: OWNER,
  audience: 'shared',
  files: FILES_OF[incident],
  rhymes: [],
  ...facts,
});

export const WIKIMEDIA_SORE_SPOTS: SampleSoreSpot[] = [
  soreSpot('varnish', {
    occurredOn: '2019-02-11',
    resolvedOn: '2019-02-11',
    team: 'Traffic',
    state: 'open',
    proposedOn: '2019-02-11',
    openedOn: '2019-02-11',
    words: {
      whatHappened:
        'A change to the Varnish caches left two trusted-network lists empty on cache_upload. The caches redirected every request, and upload.wikimedia.org and maps.wikimedia.org were mostly unreachable until it was reverted.',
      watchFor:
        'A VCL change can pass review and still break one cluster. The report says a more complete Puppet compiler run might have caught it. T216140, testing VCL changes against every cluster and data centre in CI, is not done.',
    },
    roles: [fix(488445), fix(490612), followUp('T216140')],
  }),
  soreSpot('gerrit', {
    occurredOn: '2019-03-27',
    resolvedOn: '2019-03-27',
    team: 'Release Engineering',
    state: 'open',
    proposedOn: '2019-03-27',
    openedOn: '2019-03-27',
    words: {
      whatHappened:
        'Gerrit’s CPU use was high for about a week, possibly because git gc had been disabled, until it stopped answering and had to be restarted. The fix turned jgit gc back on.',
      watchFor:
        'Gerrit’s gc and cache settings live in these files. The report was unsure of the cause, and nothing showed Gerrit’s insides: T184086, a Prometheus exporter for Gerrit, is not done.',
    },
    roles: [fix(499289), followUp('T184086')],
  }),
  soreSpot('portSaturation', {
    occurredOn: '2019-06-03',
    resolvedOn: '2019-06-03',
    team: 'Traffic',
    state: 'healed',
    proposedOn: '2019-06-03',
    openedOn: '2019-06-03',
    healedOn: '2020-02-05',
    words: {
      whatHappened:
        'One client in AWS downloaded media with the default python-requests User-Agent and pushed a router port in eqiad past 80%. The fix blocked that User-Agent in this file. No user-facing impact.',
      watchFor:
        'Emergency blocks and rate limits for cache_upload live here. Port saturation paged nobody: T224888 is to make it page.',
    },
    roles: [
      fix(514005),
      followUp('T224884', { on: '2019-06-06', change: 513596 }),
      followUp('T224888', { on: '2020-02-05', change: 570371 }),
    ],
  }),
  soreSpot('mwApi', {
    occurredOn: '2020-01-08',
    resolvedOn: '2020-01-08',
    team: 'SRE',
    state: 'open',
    proposedOn: '2020-01-08',
    openedOn: '2020-01-08',
    words: {
      whatHappened:
        'A MediaWiki config change made EventBus use TLS. App server requests timed out, users got server errors in every data centre, and half the Varnish frontends in esams crashed for lack of memory.',
      watchFor:
        'A crashed Varnish child was not treated as critical until Gerrit 563174. T242620, finding why ATS-tls kept marking Varnish frontends down after they restarted, is not done.',
    },
    roles: [
      fix(562849),
      fix(563174),
      followUp('T183146'),
      followUp('T217924'),
      followUp('T242411', { on: '2020-01-15', change: 564726 }),
      followUp('T242417', { on: '2020-01-22', change: 566463 }),
      followUp('T242620'),
      followUp('T243009'),
    ],
  }),
  soreSpot('maps', {
    occurredOn: '2020-02-04',
    resolvedOn: '2020-02-04',
    team: 'Maps',
    state: 'open',
    proposedOn: '2020-02-04',
    openedOn: '2020-02-04',
    words: {
      whatHappened:
        'Maps servers ran out of CPU, likely in the fallout of a MediaWiki API outage. To keep maps up for Wikimedia sites, maps requests from other sites were blocked in this file.',
      watchFor:
        'The block on other sites’ Referers is a stopgap: loosen it and the outside load comes back. T228497, a review of the maps cluster’s size, is not done.',
    },
    stopgap: `The Referer block in ${FILE.uploadVcl.path} that refuses maps requests from non-Wikimedia sites.`,
    roles: [fix(570129), fix(570140), fix(570143), fix(570147), followUp('T228497')],
  }),
];
