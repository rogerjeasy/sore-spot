/**
 * The dashboard gadget: the first rows of "What hurts most", for a team's own dashboard.
 * The same ranking as the board, read from the same pressure book, and nothing else.
 */
import type { GadgetView } from '../../shared/views/board';
import { readSettings } from '../store/support/settings';
import { numbersOf, preferredWorld, worldSummaries } from './board';
import { readNumberRows } from './numberRows';
import { loadPressure } from './pressure';

const MAX_ROWS = 10;

export async function readHurtsMost(limit: number): Promise<GadgetView> {
  const settings = await readSettings();
  const world = preferredWorld(await worldSummaries());
  const [book, changed] = await Promise.all([
    loadPressure(world, settings),
    readNumberRows({ kind: 'plans_changed', world }),
  ]);
  const rows = Math.min(Math.max(1, Math.floor(limit) || 1), MAX_ROWS);
  return {
    world,
    numbers: numbersOf(book, changed.rows.length),
    top: book.rows.slice(0, rows),
  };
}
