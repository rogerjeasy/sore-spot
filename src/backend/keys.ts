/** Names shared between the manifest and the code. Change one, change the other. */

export const JOB_QUEUE = 'sore-spot-jobs';

/** The module keys of the two pressure fields. */
export const FIELD_MODULE = {
  runInto: 'sore-spot-run-into',
  workWaiting: 'sore-spot-work-waiting',
} as const;

/** The module key of the global page, for links from the panel to the board. */
export const GLOBAL_PAGE = 'sore-spot-board';

/** The label on every Jira record the sample loader creates. Formation leaves these alone. */
export const SAMPLE_LABEL = 'sore-spot-sample';
/** The label on records made by "Make your own incident". */
export const OWN_LABEL = 'sore-spot-made';
/** The label on a cleanup task Sore Spot opened for a stopgap that may now go. */
export const CLEANUP_LABEL = 'sore-spot-cleanup';
