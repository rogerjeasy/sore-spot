/**
 * The dashboard gadget: the first rows of the board's Ranked tab, for a team's own dashboard.
 * The same ranking as the board, read from the same pressure book, and nothing else: linked
 * incidents and alerts are taken out first, as on the board.
 */
import type { World } from '../../shared/domain';
import { rowReason } from '../../shared/rankWords';
import type { GadgetView } from '../../shared/views/board';
import { readSettings } from '../store/support/settings';
import { numbersOf, preferredWorld, worldSummaries } from './board';
import { splitNoise } from './linkedNoise';
import { readNumberRows } from './numberRows';
import { loadPressure } from './pressure';

const MAX_ROWS = 10;

/** `asked` is the world the gadget was set to show; without one, the site's own records win. */
export async function readHurtsMost(limit: number, asked?: World): Promise<GadgetView> {
  const settings = await readSettings();
  const worlds = await worldSummaries();
  const world = preferredWorld(worlds, asked);
  const [book, changed] = await Promise.all([
    loadPressure(world, settings, new Date(), 'viewer'),
    readNumberRows({ kind: 'plans_changed', world }),
  ]);
  const rows = Math.min(Math.max(1, Math.floor(limit) || 1), MAX_ROWS);
  const { ranked } = splitNoise(book, settings);
  const top = ranked.slice(0, rows);
  return {
    world,
    numbers: numbersOf({ ...book, rows: ranked }, changed.rows.length),
    top,
    reasons: top.map((_, index) => rowReason(ranked, index)),
    pinned: asked !== undefined,
    siteHasRecords: worlds.some((each) => each.world === 'real' && each.soreSpots > 0),
  };
}
