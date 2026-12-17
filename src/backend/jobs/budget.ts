/**
 * Work that may be long runs under a time budget, well inside the consumer's 900 seconds, and
 * says where it stopped, so a new job can go on from there instead of timing out halfway.
 */

/** Splits a list into runs of at most `size`. */
export function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size)
    result.push(items.slice(start, start + size));
  return result;
}

/**
 * Works through `items` a batch at a time until the budget is spent. Returns the last item
 * done when it stopped early, and undefined when every item was done.
 */
export async function workWithin<T>(
  items: readonly T[],
  work: (batch: T[]) => Promise<unknown>,
  limits: { batch: number; budgetMs: number },
): Promise<T | undefined> {
  const started = Date.now();
  let last: T | undefined;
  for (const batch of chunks(items, limits.batch)) {
    if (last !== undefined && Date.now() - started > limits.budgetMs) return last;
    await work(batch);
    last = batch[batch.length - 1];
  }
  return undefined;
}
