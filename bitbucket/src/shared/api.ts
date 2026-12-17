/** Every call the companion's two screens make, typed once for both sides. */
import type { BridgeCheckReply } from '../../../src/shared/bridge/protocol';
import type { AnswerKind } from '../../../src/shared/domain';

export interface PairingView {
  paired: boolean;
  savedAt?: string;
  /** The host of Sore Spot's address, never the secret. */
  host?: string;
  /** Only a workspace admin may pair. */
  canEdit: boolean;
}

export interface CardState {
  paired: boolean;
  reply?: BridgeCheckReply;
  /** Sore Spot could not be asked: said plainly, never shown as a clear result. */
  problem?: string;
}

export interface AnswerInput {
  soreSpotId: string;
  answer: AnswerKind;
  reason: string;
  /** What the card showed it matched, as Sore Spot sent it. */
  covers?: string[];
}

export interface Api {
  getCard: { payload: undefined; result: CardState };
  answer: { payload: AnswerInput; result: CardState };
  getPairing: { payload: undefined; result: PairingView };
  savePairing: { payload: { url: string; secret: string }; result: PairingView };
  removePairing: { payload: undefined; result: PairingView };
}

export type ApiName = keyof Api;
export type Payload<N extends ApiName> = Api[N]['payload'];
export type Result<N extends ApiName> = Api[N]['result'];
export type Reply<T> = { ok: true; data: T } | { ok: false; message: string };

/** A refusal whose message is already in words a person can act on. */
export class PlainError extends Error {}
