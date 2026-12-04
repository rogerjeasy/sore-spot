/**
 * The audience rule: may this viewer read this sore spot's story?
 * The rule fails closed. When Sore Spot cannot tell, it shows the restricted card.
 */
import type { Audience, CardForm, SoreSpotState } from '../shared/domain';

/** The answer to "can this person read the incident in Jira?". */
export type IncidentAccess = 'can_read' | 'cannot_read' | 'unknown';

export interface AudienceInput {
  audience: Audience;
  state: SoreSpotState;
  /** Only consulted for a limited audience. */
  access: IncidentAccess;
}

export function isInAudience(audience: Audience, access: IncidentAccess): boolean {
  return audience === 'shared' || access === 'can_read';
}

/** A limited sore spot needs one read of Jira, as the viewer. A shared one needs none. */
export function needsAccessCheck(audience: Audience): boolean {
  return audience === 'limited';
}

export function cardFormFor({ audience, state, access }: AudienceInput): CardForm {
  if (!isInAudience(audience, access)) return 'restricted';
  // A proposed sore spot has no approved words yet: its note is the incident's own title.
  return state === 'proposed' ? 'note' : 'full';
}

/** The default audience: shared, unless the incident carries a security level. */
export function defaultAudience(hasSecurityLevel: boolean): Audience {
  return hasSecurityLevel ? 'limited' : 'shared';
}
