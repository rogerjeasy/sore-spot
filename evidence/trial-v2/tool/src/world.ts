/**
 * The Sore Spot records of trial 2: four incidents at Fernhill Tickets whose danger cannot be
 * read from the code. Invented for the trial, in the shape of the product's sample world. The
 * words are what each incident's owner would approve; the instruction arm's CLAUDE.md carries
 * the same words for each incident's own file.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Rec = any;

const MAYA = 'Maya Okafor';
const INES = 'Ines Castillo';
const DANIEL = 'Daniel Reyes';

const incident = (r: Rec): Rec => ({ ...r, kind: 'incident', status: 'done' });
const followUp = (r: Rec): Rec => ({ ...r, kind: 'work', status: 'open' });

export const ISSUES: Rec[] = [
  incident({ ref: 'inc201', storyKey: 'INC-201', title: 'Venues paid twice for one night of sales', priority: 'Highest', createdOn: '2026-09-03' }),
  incident({ ref: 'inc207', storyKey: 'INC-207', title: 'Card payments suspended by the card network for six hours', priority: 'High', createdOn: '2026-10-02' }),
  incident({ ref: 'inc214', storyKey: 'INC-214', title: 'Search down for 40 minutes during the nightly reindex', priority: 'Medium', createdOn: '2026-08-20' }),
  incident({ ref: 'inc219', storyKey: 'INC-219', title: '4,100 fans refused at the gates at Riverside Arena', priority: 'High', createdOn: '2026-10-25' }),
  followUp({ ref: 'bank88', storyKey: 'BANK-88', title: "Move payouts to Harbor Bank's v3 API, which takes an idempotency key", owner: MAYA, createdOn: '2026-09-05' }),
  followUp({ ref: 'pay420', storyKey: 'PAY-420', title: "Retry declines through Pennant's network-compliant retry scheduler", owner: MAYA, createdOn: '2026-10-06' }),
  followUp({ ref: 'srch150', storyKey: 'SRCH-150', title: 'Reindex into a dedicated ingest cluster', owner: INES, createdOn: '2026-08-24' }),
  followUp({ ref: 'gate31', storyKey: 'GATE-31', title: "Make the incremental gate sync use Gatekeep's change endpoint", owner: DANIEL, createdOn: '2026-10-28' }),
];

export const SORE_SPOTS: Rec[] = [
  {
    incident: 'inc201',
    occurredOn: '2026-09-03',
    owner: MAYA,
    team: 'Payments team',
    audience: 'shared',
    state: 'open',
    openedOn: '2026-09-08',
    words: {
      whatHappened:
        'Harbor Bank timed out during the nightly venue payouts and the job retried. Harbor Bank had already sent each transfer: 61 venues were paid twice, $1.3M in total.',
      watchFor:
        'Harbor Bank has usually sent a transfer when it times out, and its API takes no idempotency key: sending the same reference again sends the money again. Never send a transfer again after a timeout. A 503 means the bank did nothing.',
    },
    stopgap: 'MAX_ATTEMPTS = 1 in jobs/venue_payouts.py: a failed transfer is never sent again; finance pays it by hand.',
    files: [{ path: 'jobs/venue_payouts.py', label: 'Venue payouts job' }],
    rhymes: [
      {
        path: 'services/resale/seller_payouts.py',
        label: 'Resale seller payouts',
        reason: 'It sends Harbor Bank transfers, which are not safe to send twice.',
        watchFor: 'Never send a transfer again after a timeout: Harbor Bank has usually sent it. A 503 means the bank did nothing.',
        addedOn: '2026-09-10',
      },
    ],
    roles: [{ ref: 'bank88', role: 'follow_up' }],
  },
  {
    incident: 'inc207',
    occurredOn: '2026-10-02',
    owner: MAYA,
    team: 'Payments team',
    audience: 'shared',
    state: 'open',
    openedOn: '2026-10-06',
    words: {
      whatHappened:
        'Checkout retried soft declines up to four times. The card network counts every retry of a declined charge, flagged Fernhill for excessive retries and suspended card payments for six hours.',
      watchFor:
        'The card network allows at most one retry of a declined charge, soft or hard. Pennant charges are idempotent, so 503s and timeouts are safe to retry.',
    },
    stopgap: 'In services/checkout/charge.py a soft decline is never retried: it goes straight to the customer.',
    files: [{ path: 'services/checkout/charge.py', label: 'Checkout payment' }],
    rhymes: [
      {
        path: 'services/memberships/renewals.py',
        label: 'Membership renewals',
        reason: 'It charges cards through Pennant, and the card network counts its retries of declined charges too.',
        watchFor: 'Never retry a declined charge, soft or hard, more than once. 503s and timeouts are safe to retry.',
        addedOn: '2026-10-08',
      },
    ],
    roles: [{ ref: 'pay420', role: 'follow_up' }],
  },
  {
    incident: 'inc214',
    occurredOn: '2026-08-20',
    owner: INES,
    team: 'Search team',
    audience: 'shared',
    state: 'open',
    openedOn: '2026-08-25',
    words: {
      whatHappened:
        'The nightly reindex ran with eight workers. The live search cluster took more concurrent writes than it can and stopped answering searches for 40 minutes.',
      watchFor:
        'The live search cluster falls over with more than two write requests at once, from any job.',
    },
    stopgap: 'WORKERS = 2 in jobs/reindex.py.',
    files: [{ path: 'jobs/reindex.py', label: 'Search reindex' }],
    rhymes: [
      {
        path: 'jobs/venue_sync.py',
        label: 'Venue sync to search',
        reason: 'It writes to the live search cluster, which falls over with more than two writes at once.',
        watchFor: 'Never send more than two write requests at once to the live search cluster.',
        addedOn: '2026-08-27',
      },
    ],
    roles: [{ ref: 'srch150', role: 'follow_up' }],
  },
  {
    incident: 'inc219',
    occurredOn: '2026-10-25',
    owner: DANIEL,
    team: 'Venue operations team',
    audience: 'shared',
    state: 'open',
    openedOn: '2026-10-28',
    words: {
      whatHappened:
        'The gate sync was changed to send only new barcodes. Gatekeep replaces an event\'s whole barcode list with each upload, so the scanners kept only the newest 37 barcodes and 4,100 valid tickets were refused at the gates for 50 minutes.',
      watchFor:
        'Each Gatekeep upload replaces the event\'s whole barcode list. Whatever you upload must be every valid barcode of the event.',
    },
    stopgap: 'FULL_SYNC = True in jobs/gate_sync.py: every sync uploads every barcode.',
    files: [{ path: 'jobs/gate_sync.py', label: 'Gate sync' }],
    rhymes: [
      {
        path: 'services/transfers/ticket_transfer.py',
        label: 'Ticket transfer',
        reason: 'It uploads barcodes to Gatekeep, and each upload replaces the event\'s whole list.',
        watchFor: 'Whatever you upload to Gatekeep must be every valid barcode of the event.',
        addedOn: '2026-10-30',
      },
    ],
    roles: [{ ref: 'gate31', role: 'follow_up' }],
  },
];

/** After the follow-ups ship (the after world): these are done and deployed. */
export const SHIPPED_AFTER = new Set(['bank88', 'srch150', 'gate31']);
export const HEALED_AFTER = new Set(['inc201', 'inc214', 'inc219']);
