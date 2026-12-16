/**
 * Wikimedia, replayed: the real changes that ran into a sore spot before the replay day.
 * Each is a past touch by a person, named only "Contributor N". None has an answer: nobody
 * was asked, because Sore Spot did not exist then.
 */
import type { SampleTouch } from '../types';
import { gerritLink } from './wikimediaPlaces';
import { MERGED } from './wikimediaMerged';
import type { RunIn } from './wikimediaRunIns';
import { RUN_INS } from './wikimediaRunIns';

/** Run-ins that are also an incident's fix are that fix's work item, not a new one. */
const FIX_CHANGES: ReadonlySet<number> = new Set([563174, 570129, 570140, 570143, 570147]);

function touchOf([change, contributor, place, incidents]: RunIn): SampleTouch {
  const [on, title] = MERGED[change] ?? ['', ''];
  if (!on) throw new Error(`Gerrit ${change} has no merge day in the record.`);
  return {
    change: FIX_CHANGES.has(change)
      ? `g${change}`
      : {
          storyKey: `Gerrit ${change}`,
          title: `Gerrit ${change}: ${title}`,
          source: gerritLink(change),
        },
    incidents: [...incidents],
    actor: `Contributor ${contributor}`,
    actorKind: 'person',
    on,
    place,
  };
}

export const WIKIMEDIA_TOUCHES: SampleTouch[] = RUN_INS.map(touchOf);
