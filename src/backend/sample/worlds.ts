/** The sample worlds "Start here" can load. One is loaded at a time. */
import type { SampleWorldId } from '../../shared/views/start';
import { FERNHILL } from './data/fernhill';
import { WIKIMEDIA } from './data/wikimedia';
import type { SampleWorld } from './types';

export const SAMPLE_WORLDS: Readonly<Record<SampleWorldId, SampleWorld>> = {
  wikimedia: WIKIMEDIA,
  fernhill: FERNHILL,
};

export const isSampleWorldId = (value: unknown): value is SampleWorldId =>
  typeof value === 'string' && Object.hasOwn(SAMPLE_WORLDS, value);

/** A job queued before there were two worlds names none: it was Fernhill. */
export const sampleWorldOf = (id: SampleWorldId | undefined): SampleWorld =>
  SAMPLE_WORLDS[id ?? 'fernhill'];
