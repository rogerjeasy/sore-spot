/** The board's "Since install" tiles, in words a director can read without the rest. */
import type { SinceInstall } from '../core/sinceInstall';
import { age, formatDate, wordFor } from './format';

export interface SinceInstallTile {
  value: string;
  label: string;
}

export interface SinceInstallWords {
  title: string;
  /** Each count above zero, in order. */
  tiles: SinceInstallTile[];
  /** Said when nothing shipped: honest at zero, never a row of zeros. */
  none?: string;
}

const counted = (count: number, label: string): SinceInstallTile[] =>
  count > 0 ? [{ value: String(count), label }] : [];

export function sinceInstallLines(view: SinceInstall): SinceInstallWords {
  const day = formatDate(view.since);
  const tiles = [
    ...counted(view.shipped, `${wordFor(view.shipped, 'follow-up')} shipped`),
    ...(view.medianDays === undefined
      ? []
      : [{ value: age(view.medianDays), label: 'median from incident to production' }]),
    ...counted(view.healed, `${wordFor(view.healed, 'sore spot')} healed`),
    ...counted(view.toldToGoAhead, `${wordFor(view.toldToGoAhead, 'work item')} told to go ahead`),
  ];
  return {
    title: `Since install, ${day}`,
    tiles,
    none:
      view.shipped === 0
        ? `No follow-up has shipped since Sore Spot was installed on ${day}.`
        : undefined,
  };
}
