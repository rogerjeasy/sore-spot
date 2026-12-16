/**
 * Wikimedia, replayed: where the public record lives, and the files of operations/puppet
 * that five real incidents touched. Every path is real; the labels are ours.
 */
import type { SamplePlace } from '../types';

/** The five incidents, by the name the world's data uses for them. */
export type WikimediaIncident = 'varnish' | 'portSaturation' | 'gerrit' | 'mwApi' | 'maps';

/** The real day the record is replayed as of: the day Gerrit 571697 was uploaded for review. */
export const REPLAY_DAY = '2020-02-12';

/** The GitHub mirror of operations/puppet, so a pull request there matches these paths. */
export const REPOSITORY = 'wikimedia/operations-puppet';

export const gerritLink = (change: number): string =>
  `https://gerrit.wikimedia.org/r/c/operations/puppet/+/${change}`;
export const phabricatorLink = (task: string): string =>
  `https://phabricator.wikimedia.org/${task}`;
export const wikitechLink = (page: string): string =>
  `https://wikitech.wikimedia.org/wiki/Incidents/${page.replace(/ /g, '_')}`;

const place = (path: string, label: string): SamplePlace => ({ path, label });

export const FILE = {
  instancePair: place('modules/cacheproxy/manifests/instance_pair.pp', 'Cache proxy instance pair'),
  textCache: place('modules/profile/manifests/cache/text.pp', 'Text cache profile'),
  varnishInstance: place('modules/varnish/manifests/instance.pp', 'Varnish instance'),
  wikimediaVcl: place('modules/varnish/manifests/wikimedia_vcl.pp', 'Wikimedia VCL'),
  commonVcl: place(
    'modules/varnish/templates/vcl/wikimedia-common.inc.vcl.erb',
    'Shared VCL for every cache',
  ),
  availabilityAlerts: place(
    'modules/monitoring/manifests/alerts/http_availability.pp',
    'HTTP availability alerts',
  ),
  uploadVcl: place('modules/varnish/templates/upload-frontend.inc.vcl.erb', 'Upload frontend VCL'),
  gerritGitConfig: place('modules/gerrit/files/homedir/.gitconfig', 'Gerrit git settings'),
  gerritConfig: place('modules/gerrit/templates/gerrit.config.erb', 'Gerrit configuration'),
  atsBackend: place('modules/profile/manifests/trafficserver/backend.pp', 'ATS backend profile'),
} as const;

/**
 * Each incident's files: those changed by the changes its report links that merged within
 * 14 days, the replay study's rule. Files outside operations/puppet are left out.
 */
export const FILES_OF: Record<WikimediaIncident, SamplePlace[]> = {
  varnish: [
    FILE.instancePair,
    FILE.textCache,
    FILE.varnishInstance,
    FILE.wikimediaVcl,
    FILE.commonVcl,
    FILE.availabilityAlerts,
  ],
  portSaturation: [FILE.uploadVcl],
  gerrit: [FILE.gerritGitConfig, FILE.gerritConfig],
  mwApi: [FILE.atsBackend, FILE.varnishInstance],
  maps: [FILE.uploadVcl],
};
