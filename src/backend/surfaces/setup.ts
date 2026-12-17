/**
 * Getting ready: the tables exist, the site has been examined, and its incidents have
 * been read once. Every entry point passes through here, so Sore Spot works even when
 * the install event was missed.
 */
import { lookForPressureFields } from '../services/fieldLookup';
import { requestScan } from '../services/siteScan';
import { refreshSite } from '../services/sweep';
import { ensureSchema, runMigrations } from '../store/schema/migrate';
import { latestScan } from '../store/support/records';
import { perInstallation } from '../installation';
import { readSiteState } from '../store/support/settings';

/** Ready on this installation: a warm runtime may serve another site next. */
const ready = perInstallation<true>();

async function setUp(): Promise<void> {
  await ensureSchema();
  if (!(await readSiteState())) await refreshSite();
  if (!(await latestScan())) await requestScan();
  ready.set(true);
}

/** Ready, and Sore Spot's two fields looked for again while Jira has not yet made them. */
export async function ensureReady(): Promise<void> {
  if (!ready.get()) await setUp();
  await lookForPressureFields();
}

/** Run on install and on upgrade: new tables, a fresh look at the site, and a scan. */
export async function install(): Promise<void> {
  await runMigrations();
  await refreshSite();
  await requestScan();
}
