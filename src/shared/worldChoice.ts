/**
 * Which records a page or the dashboard gadget shows when nobody asked for one: the site's own
 * whenever it has any, however large the loaded sample; the sample only while the site has
 * nothing of its own. Sample data is shown otherwise only on request.
 */
import type { World } from './domain';
import type { WorldSummary } from './views/board';

export function preferredWorld(worlds: readonly WorldSummary[], asked?: World): World {
  if (asked) return asked;
  const count = (world: World) => worlds.find((summary) => summary.world === world)?.soreSpots ?? 0;
  return count('real') === 0 && count('sample') > 0 ? 'sample' : 'real';
}
