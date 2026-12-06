/** Fernhill Tickets: seven incidents and what each left behind. Sample data. */
import type { SampleSoreSpot } from '../types';

const MAYA = 'Maya Okafor';
const INES = 'Ines Castillo';
const SAME_CAUSE = 'It sends a payment request that is not safe to repeat.';

export const FERNHILL_SORE_SPOTS: SampleSoreSpot[] = [
  {
    incident: 'inc109',
    occurredOn: '2026-01-22',
    resolvedOn: '2026-01-22',
    owner: 'Daniel Reyes',
    team: 'Checkout team',
    audience: 'shared',
    state: 'healed',
    proposedOn: '2026-01-22',
    openedOn: '2026-01-27',
    healedOn: '2026-02-13',
    words: {
      whatHappened:
        'Two requests for the same basket arrived together, and each applied the promo code. 640 orders were discounted twice.',
      watchFor:
        'The basket check runs in the application, so two requests at once can both pass it.',
    },
    files: [{ path: 'services/promotions/apply_code.py', label: 'Promo code application' }],
    rhymes: [],
    roles: [
      { ref: 'promo-fix', role: 'fix' },
      { ref: 'promo-follow', role: 'follow_up', deployedOn: '2026-02-13' },
    ],
  },
  {
    incident: 'inc118',
    occurredOn: '2026-03-03',
    resolvedOn: '2026-03-03',
    owner: INES,
    team: 'Search team',
    audience: 'shared',
    state: 'healed',
    proposedOn: '2026-03-03',
    openedOn: '2026-03-09',
    healedOn: '2026-04-20',
    words: {
      whatHappened:
        'An index rebuild replaced the live index before the new one was complete. Search returned nothing for 38 minutes.',
      watchFor: 'A rebuild writes into the live index. Do not start one during an on-sale.',
    },
    files: [{ path: 'services/search/index_rebuild.py', label: 'Search index rebuild' }],
    rhymes: [],
    roles: [
      { ref: 'search-fix', role: 'fix' },
      { ref: 'search-follow', role: 'follow_up', deployedOn: '2026-04-20' },
    ],
  },
  {
    incident: 'inc142',
    occurredOn: '2026-06-12',
    resolvedOn: '2026-06-12',
    owner: MAYA,
    team: 'Payments team',
    audience: 'shared',
    state: 'open',
    proposedOn: '2026-11-02',
    openedOn: '2026-11-03',
    words: {
      whatHappened:
        'The payment provider timed out during an on-sale. Checkout retried, and every retry charged the card again. 1,912 customers were charged twice.',
      watchFor:
        'Payment requests are not safe to repeat yet. The single-retry guard in this file is the only protection.',
    },
    stopgap:
      'The guard in services/checkout/payment_retry.py that refuses a second charge for the same basket within ten minutes.',
    files: [{ path: 'services/checkout/payment_retry.py', label: 'Checkout payment retry' }],
    rhymes: [
      {
        path: 'jobs/refunds.py',
        label: 'Refund job',
        reason: SAME_CAUSE,
        watchFor: 'Do not retry a refund request that may already have been sent.',
        addedOn: '2026-11-03',
      },
      {
        path: 'jobs/venue_payouts.py',
        label: 'Venue payouts job',
        reason: SAME_CAUSE,
        watchFor: 'Do not retry a payment request that may already have been sent.',
        addedOn: '2026-11-03',
      },
    ],
    roles: [
      { ref: 'pay-fix', role: 'fix' },
      { ref: 'pay311', role: 'follow_up' },
      { ref: 'pay312', role: 'follow_up', deployedOn: '2026-07-02' },
      { ref: 'pay313', role: 'follow_up', codeStatement: 'no_code' },
    ],
  },
  {
    incident: 'inc155',
    occurredOn: '2026-08-28',
    resolvedOn: '2026-08-29',
    owner: INES,
    team: 'Platform team',
    audience: 'limited',
    state: 'open',
    proposedOn: '2026-11-02',
    openedOn: '2026-11-04',
    words: {
      whatHappened:
        'A change to the email queue matched tickets to the wrong customers. 2,340 tickets were emailed to people who had not bought them.',
      watchFor:
        'Ticket emails are sent from two code paths. Only one of them checks that the ticket belongs to the customer.',
    },
    files: [
      { path: 'services/email/ticket_mailer.py', label: 'Ticket mailer' },
      { path: 'services/email/customer_match.py', label: 'Customer match' },
    ],
    rhymes: [],
    roles: [
      { ref: 'email-fix', role: 'fix' },
      { ref: 'plat207', role: 'follow_up' },
      { ref: 'plat208', role: 'follow_up' },
    ],
  },
  {
    incident: 'inc160',
    occurredOn: '2026-10-14',
    resolvedOn: '2026-10-14',
    owner: MAYA,
    team: 'Payments team',
    audience: 'shared',
    state: 'open',
    proposedOn: '2026-11-02',
    openedOn: '2026-11-03',
    words: {
      whatHappened:
        'The refund job timed out and was retried. 312 refunds were sent twice, $37,440 in total.',
      watchFor:
        'Refund requests are not safe to repeat yet. Do not retry a refund that may already have been sent.',
    },
    files: [{ path: 'jobs/refunds.py', label: 'Refund job' }],
    rhymes: [],
    roles: [
      { ref: 'refund-fix', role: 'fix' },
      { ref: 'pay311', role: 'follow_up' },
    ],
  },
  {
    // A re-injury: INC-118 healed on 20 April, and the same code hurt again in September.
    incident: 'inc168',
    occurredOn: '2026-09-17',
    resolvedOn: '2026-09-17',
    owner: INES,
    team: 'Search team',
    audience: 'shared',
    state: 'open',
    proposedOn: '2026-11-02',
    openedOn: '2026-11-05',
    words: {
      whatHappened:
        'The rebuilt index was swapped in before two replicas had caught up. Search showed sold-out events as on sale for 22 minutes, and 410 people reached a checkout that failed.',
      watchFor:
        'The swap after a rebuild assumes every replica is current. Do not shorten or remove the wait before the swap.',
    },
    stopgap: 'The manual hold in services/search/index_rebuild.py: a person approves every swap.',
    files: [{ path: 'services/search/index_rebuild.py', label: 'Search index rebuild' }],
    rhymes: [],
    roles: [
      { ref: 'search-fix2', role: 'fix' },
      { ref: 'search-follow2', role: 'follow_up' },
    ],
  },
  {
    incident: 'inc163',
    occurredOn: '2026-11-06',
    resolvedOn: '2026-11-06',
    owner: 'Daniel Reyes',
    team: 'Web team',
    audience: 'shared',
    state: 'proposed',
    proposedOn: '2026-11-06',
    files: [],
    rhymes: [],
    roles: [
      { ref: 'web431', role: 'possible' },
      { ref: 'web432', role: 'possible' },
    ],
  },
];
