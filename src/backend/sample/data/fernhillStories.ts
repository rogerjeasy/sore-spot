/**
 * Fernhill Tickets: each sample work item's description, telling its part of the story the
 * way a team would write it in Jira. One paragraph per line. Sample data, invented for the demo.
 *
 * Story dates move so the story ends today, and Jira gives each record a new key, so a
 * description names other work by its title and never by a date or a story key.
 */
import type { Ref } from '../types';

const FIX_GOES_WHEN = 'Done when deployed to production.';

export const FERNHILL_STORIES: Record<Ref, string> = {
  // Incidents: what happened, who was affected, the stopgap.
  inc109: [
    'What happened: two requests for the same basket arrived at the same moment, and each applied the customer’s promo code. The basket check runs in the application, so both requests passed it.',
    'Customers affected: 640 orders were discounted twice. Finance absorbed the difference.',
    'Stopgap: checkout now refuses a promo code that is already on the basket.',
    'Follow-up: apply each promo code once per basket, enforced in the database.',
  ].join('\n'),
  inc118: [
    'What happened: a scheduled index rebuild replaced the live search index before the new one was complete. Search returned no results for 38 minutes during the morning peak.',
    'Customers affected: every visitor who searched in that window. Support logged about 1,100 contacts.',
    'Stopgap: search was pointed back at the previous index by hand, and scheduled rebuilds were paused.',
    'Follow-up: rebuild the index beside the live one, and swap only when the new one is complete.',
  ].join('\n'),
  inc142: [
    'What happened: a stadium tour went on sale at 10:00. At 10:02 the payment provider began timing out. Checkout retried each timed-out payment up to three times, and every retry charged the card again. The team stopped it at 10:49.',
    'Customers affected: 1,912 customers were charged twice. Fernhill refunded $229,440.',
    'Stopgap: retries were cut to one, and a guard in services/checkout/payment_retry.py refuses a second charge for the same basket within ten minutes. The guard is blunt, and it is the only protection.',
    'Follow-ups agreed at the review: make payment requests safe to repeat (the real fix), alert on duplicate charges, and update the payments runbook.',
  ].join('\n'),
  inc155: [
    'What happened: a change to the email queue matched tickets to the wrong customer records. Ticket emails are sent from two code paths, and only one of them checks that the ticket belongs to the customer.',
    'Customers affected: 2,340 tickets were emailed to people who had not bought them. Every affected ticket was cancelled and reissued.',
    'Stopgap: the queue change was rolled back.',
    'Follow-ups: send every ticket email through the one checked path, and test the customer match before sending.',
  ].join('\n'),
  inc160: [
    'What happened: a show was cancelled and the refund job began paying customers back. The job timed out and was retried, and refunds that had already gone out were sent again.',
    'Customers affected: 312 refunds were sent twice, $37,440 in total, recovered by hand over the following week.',
    'Stopgap: the refund job no longer retries a refund that timed out.',
    'Cause: the same as the double charges at checkout. Payment requests are not safe to repeat, and the follow-up that would make them safe is still unfinished.',
  ].join('\n'),
  inc168: [
    'What happened: after an index rebuild, the new index was swapped in before two replicas had caught up. For 22 minutes, search showed sold-out events as on sale.',
    'Customers affected: 410 people reached a checkout that then failed.',
    'Stopgap: a person now approves every index swap by hand.',
    'This is the same code as the earlier search outage, whose fix had shipped. The cure did not cover the replicas.',
  ].join('\n'),
  inc163: [
    'What happened: after a browser update, venue maps waited for the phone’s location before loading. When people declined to share it, the map never appeared, and seat picking was blocked on phones for about three hours.',
    'Customers affected: about 6,000 phone sessions could not pick seats. Most finished on a computer.',
    'Stopgap: none yet. Two pieces of linked work are proposed as follow-ups and wait for the owner’s review.',
  ].join('\n'),

  // Same-day fixes and the follow-ups promised at each review.
  'promo-fix': [
    'Same-day fix for promo codes applied twice: checkout refuses a code that is already on the basket.',
    'The check runs in the application, so two requests at once can still both pass it. The follow-up moves the rule into the database.',
  ].join('\n'),
  'promo-follow': [
    'The real fix for promo codes applied twice: a unique constraint, so each promo code can be applied once per basket whatever the timing of the requests.',
    `${FIX_GOES_WHEN} The application check can then go.`,
  ].join('\n'),
  'search-fix':
    'Same-day fix for the search outage: point search back at the previous index and pause scheduled rebuilds.',
  'search-follow': [
    'Build the new index beside the live one and swap only once it is complete, so a rebuild never leaves search empty.',
    `Scheduled rebuilds stay paused until this ships. ${FIX_GOES_WHEN}`,
  ].join('\n'),
  'search-fix2':
    'Same-day fix for sold-out events showing as on sale: search was pointed back at the previous index, and a manual hold now stops every swap until a person approves it.',
  'search-follow2': [
    'The real fix: before swapping in a rebuilt index, wait until every replica reports it as current, and refuse the swap otherwise.',
    `When this is deployed, the manual hold on swaps can be removed. ${FIX_GOES_WHEN}`,
  ].join('\n'),
  'pay-fix': [
    'Same-day fix for customers charged twice: checkout retries a timed-out payment once instead of three times, and a guard refuses a second charge for the same basket within ten minutes.',
    'The guard is a stopgap. It is the only thing stopping a retry from charging a card again.',
  ].join('\n'),
  pay311: [
    'The real fix for customers charged twice. Send an idempotency key with every payment, refund and payout request, so the provider ignores a repeat of a request it has already processed.',
    'Acceptance: every request to the payment provider from checkout, the refund job and the venue payouts job carries a key that stays the same across retries.',
    'Once this ships, a retry can never charge, refund or pay out twice, and the guard in checkout can be removed.',
    'Its owner moved to the Search team, and it has had no owner since. It is labelled Low.',
  ].join('\n'),
  pay312: [
    'Page the payments on-call when the same card is charged twice for one basket within an hour.',
    'Deployed. It tells the team quickly, but it does not stop a double charge.',
  ].join('\n'),
  pay313:
    'Add the double-charge steps to the payments runbook: how to stop retries, find the customers affected, and refund them. Documentation only, no code.',
  'refund-fix':
    'Same-day fix for refunds sent twice: the refund job no longer retries a refund that timed out. A timed-out refund is checked by hand.',
  plat207: [
    'The real fix for tickets emailed to the wrong customers: remove the second sending path, so every ticket email goes through the path that checks the ticket belongs to the customer.',
    FIX_GOES_WHEN,
  ].join('\n'),
  plat208: [
    'Run the customer match against known orders before any batch of ticket emails is sent.',
    'Closed as Won’t Do: the team decided one checked path was enough. Closing it does not heal the sore spot; a named person can accept the risk instead.',
  ].join('\n'),
  'email-fix':
    'Same-day fix for tickets emailed to the wrong customers: the email queue change was rolled back, and sending resumed on the old queue.',
  web431: [
    'Load the venue map first, and ask for the phone’s location only when the customer taps “Near me”.',
    'Linked to the venue maps incident. Its owner has not yet confirmed it as a follow-up.',
  ].join('\n'),
  web432: [
    'Alert the web on-call when more than 2% of venue map loads fail within five minutes.',
    'Linked to the venue maps incident. Its owner has not yet confirmed it as a follow-up.',
  ].join('\n'),

  // Work that ran into a sore spot.
  pay340: [
    'Move the refund job onto the new job runner, with the other payment jobs.',
    'The new runner retries failed jobs by default, and refund requests are not yet safe to repeat. This waits for the follow-up that makes them safe.',
  ].join('\n'),
  chk907: [
    'Clean up the checkout retry path: one retry policy instead of three special cases. Assigned to a coding agent.',
    'The clean-up would remove the guard that stops double charges, so it waits until payment requests are safe to repeat.',
  ].join('\n'),
  pay352: [
    'The payouts job sometimes times out at the provider. Add retries so venues are paid on time. Assigned to a coding agent.',
    'Retrying a payout request that may already have been sent could pay a venue twice.',
  ].join('\n'),
  chk911:
    'Log each payment request and its retry with the basket id, so support can trace a failed payment. Logging only.',
  plat221: [
    'Let support resend a customer’s ticket email from the order page.',
    'A resend would use the sending path that does not check the customer, so this waits for the one checked path.',
  ].join('\n'),

  // Planned work, not started.
  pay360: [
    'Venues wait up to three days for their money after a show. Run the payouts job more often, and in parallel, so they are paid the next morning.',
    'Changes jobs/venue_payouts.py.',
  ].join('\n'),
  chk915: 'Offer Apple Pay as a payment method at checkout.',
  pay356: 'Show booking and card fees on the basket page, before the customer pays.',
  pay358: 'Give support a button in the admin tool to retry a failed venue payout by hand.',
};
