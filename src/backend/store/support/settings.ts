/** The settings store: the team's rules and the detected state of the site. */
import type { EffectiveSettings, SiteState, TeamSettings } from '../../../shared/settings';
import { DEFAULT_SETTINGS, isTestPipelineOn } from '../../../shared/settings';
import { perInstallation } from '../../installation';
import { createMapper, execute, nowIso, selectOne } from '../db';

interface SettingRow {
  name: string;
  value: unknown;
}

const toRow = createMapper<SettingRow>({ json: ['value'] });
const TEAM = 'team';
const SITE = 'site';

async function read<T>(name: string): Promise<T | undefined> {
  const row = await selectOne(toRow, 'SELECT name, value FROM setting WHERE name = ?', [name]);
  return row?.value as T | undefined;
}

/**
 * Settings are read on every request, so one request reads them from the store once. A warm
 * runtime may serve another site next, so the copy is kept per installation.
 */
const CACHE_MS = 5_000;
const cache = perInstallation<{ settings: EffectiveSettings; at: number }>();

async function write(name: string, value: unknown, updatedBy?: string): Promise<void> {
  cache.clear();
  const query = `INSERT INTO setting (name, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by),
    updated_at = VALUES(updated_at)`;
  await execute(query, [name, JSON.stringify(value), updatedBy ?? null, nowIso()]);
}

export async function readTeamSettings(): Promise<TeamSettings> {
  const stored = (await read<Partial<TeamSettings>>(TEAM)) ?? {};
  // A rule saved before a field existed keeps its values and takes the new field's default.
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    followUpMarking: { ...DEFAULT_SETTINGS.followUpMarking, ...stored.followUpMarking },
    fixMarking: { ...DEFAULT_SETTINGS.fixMarking, ...stored.fixMarking },
  };
}

export const writeTeamSettings = (settings: TeamSettings, by?: string): Promise<void> =>
  write(TEAM, settings, by);

/** A measurement kept between scans, such as the site's recurring incidents. */
export const readSnapshot = <T>(name: string): Promise<T | undefined> => read<T>(name);
export const writeSnapshot = (name: string, value: unknown): Promise<void> => write(name, value);

export const readSiteState = (): Promise<SiteState | undefined> => read<SiteState>(SITE);
export const writeSiteState = (state: SiteState): Promise<void> => write(SITE, state);

/** A site not yet examined: assume nothing reports to Jira, which is the safe reading. */
export const unknownSite = (): SiteState => ({
  installedAt: nowIso(),
  baseUrl: '',
  priorityOrder: ['Highest', 'High', 'Medium', 'Low', 'Lowest'],
  hasCodeHost: false,
  hasDeploymentInfo: false,
  pressureFields: {},
  detectedAt: '',
});

async function loadSettings(): Promise<EffectiveSettings> {
  const [team, storedSite] = await Promise.all([readTeamSettings(), readSiteState()]);
  const site = storedSite ?? unknownSite();
  return {
    ...team,
    priorityOrder: team.priorityOrder.length ? team.priorityOrder : site.priorityOrder,
    site,
    testPipelineOn: isTestPipelineOn(team),
  };
}

export async function readSettings(): Promise<EffectiveSettings> {
  const cached = cache.get();
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.settings;
  const settings = await loadSettings();
  cache.set({ settings, at: Date.now() });
  return settings;
}
