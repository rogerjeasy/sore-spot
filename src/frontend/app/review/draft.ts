/** The review as the owner is editing it, before anything is approved. */
import type {
  FileInput,
  ReviewInput,
  ReviewView,
  RhymeInput,
  RoleInput,
} from '../../../shared/views/review';

/** A possible follow-up is offered as a follow-up, for the owner to confirm or change. */
const toRole = (role: ReviewView['roles'][number]): RoleInput => ({
  workItemId: role.workItem.id,
  role: role.role === 'possible' ? 'follow_up' : role.role,
  codeStatement: role.codeStatement,
});

export function toDraft(view: ReviewView): ReviewInput {
  const places = (kind: 'file' | 'rhyme') => view.places.filter((place) => place.kind === kind);
  return {
    soreSpotId: view.soreSpotId,
    whatHappened: view.words.whatHappened,
    watchFor: view.words.watchFor,
    team: view.team,
    audience: view.audience,
    stopgap: view.stopgap ?? '',
    roles: view.roles.map(toRole),
    files: places('file').map((place): FileInput => ({
      path: place.path ?? '',
      repository: place.repository,
      label: place.label,
    })),
    rhymes: places('rhyme').map((place): RhymeInput => ({
      path: place.path ?? '',
      repository: place.repository,
      label: place.label,
      reason: place.reason ?? '',
      watchFor: place.watchFor,
    })),
  };
}

export type Change = (changes: Partial<ReviewInput>) => void;

/** Replaces one item of a list, by its position. */
export const replaceAt = <T>(items: readonly T[], index: number, changes: Partial<T>): T[] =>
  items.map((item, position) => (position === index ? { ...item, ...changes } : item));

export const removeAt = <T>(items: readonly T[], index: number): T[] =>
  items.filter((_, position) => position !== index);
