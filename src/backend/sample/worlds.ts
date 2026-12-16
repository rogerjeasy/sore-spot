/** The sample worlds "Start here" can load. One is loaded at a time. */
import type { SampleWorldId } from '../../shared/views/start';
import { FERNHILL } from './data/fernhill';
import type { SampleWorld } from './types';

export const SAMPLE_WORLDS: Readonly<Partial<Record<SampleWorldId, SampleWorld>>> = {
  fernhill: FERNHILL,
};

/** A job queued before there were two worlds names none: it was Fernhill. */
export const sampleWorldOf = (id: SampleWorldId | undefined): SampleWorld =>
  SAMPLE_WORLDS[id ?? 'fernhill'] ?? FERNHILL;
