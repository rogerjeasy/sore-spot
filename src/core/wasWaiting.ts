/**
 * Work that waited for a follow-up and was let go when it shipped. Its panel keeps saying so,
 * quietly, rather than falling back to "no sore spot", as if it had never been held.
 */

/** The latest row of one (work item, follow-up) pair on the waiting list. */
export interface PairLatest {
  followUpId: string;
  kind: 'added' | 'released';
  ref: string;
}

/** A follow-up's latest deployment record: where and when it went. */
export interface ShippedRecord {
  workItemId: string;
  state: string;
  at: string;
}

export interface WasWaiting {
  followUpId: string;
  /** When the follow-up reached production. */
  shippedAt: string;
}

/**
 * Pairs whose latest row is a release by shipping, for a follow-up whose latest deployment
 * reached production. A wait that ended because the work item itself ended, or one whose
 * follow-up never shipped (an answer changed), is not this.
 */
export function wasWaitingOf(
  latest: readonly PairLatest[],
  shipped: readonly ShippedRecord[],
): WasWaiting[] {
  const deployedAt = new Map(
    shipped
      .filter((record) => record.state === 'successful')
      .map((record) => [record.workItemId, record.at]),
  );
  return latest.flatMap((pair) => {
    const shippedAt = deployedAt.get(pair.followUpId);
    if (pair.kind !== 'released' || pair.ref.startsWith('ended:') || !shippedAt) return [];
    return [{ followUpId: pair.followUpId, shippedAt }];
  });
}
