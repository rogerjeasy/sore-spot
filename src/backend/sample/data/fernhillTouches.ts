/**
 * Fernhill Tickets: the changes that ran into a sore spot before the visitor arrives.
 * Sample data, loaded as past touches and labelled so on every screen.
 */
import type { SampleTouch } from '../types';

const RETRY = 'services/checkout/payment_retry.py';
const REFUNDS = 'jobs/refunds.py';
const PAYOUTS = 'jobs/venue_payouts.py';
const MAILER = 'services/email/ticket_mailer.py';
const MATCH = 'services/email/customer_match.py';
const BOTH = ['inc142', 'inc160'];
const DANIEL = 'Daniel Reyes';
const INES = 'Ines Castillo';
const MAYA = 'Maya Okafor';
const past = (storyKey: string, title: string) => ({ storyKey, title });

export const FERNHILL_TOUCHES: SampleTouch[] = [
  // Fourteen pieces of work ran into the sore spots PAY-311 would heal: 6 people, 3 agents.
  {
    change: past('CHK-889', 'Raise the checkout timeout for slow providers'),
    incidents: ['inc142'],
    actor: 'person-3',
    actorKind: 'person',
    on: '2026-11-12',
    place: RETRY,
    answer: {
      kind: 'plan_changed',
      line: 'Was going to add a second retry for slow providers. Raised the timeout instead.',
      by: 'Priya Nair',
    },
  },
  {
    change: past('PAY-331', 'Batch refund requests'),
    incidents: BOTH,
    actor: 'agent-3',
    actorKind: 'agent',
    on: '2026-11-14',
    place: REFUNDS,
    answer: {
      kind: 'plan_changed',
      line: 'Planned to resend a failed batch. A failed batch is now checked against the provider first.',
      by: MAYA,
      confirmedBy: MAYA,
    },
  },
  {
    change: past('PAY-336', 'Add metrics to the refund job'),
    incidents: BOTH,
    actor: 'person-1',
    actorKind: 'person',
    on: '2026-11-16',
    place: REFUNDS,
    answer: {
      kind: 'not_affected',
      line: 'Metrics only. No request is sent or repeated.',
      by: 'Tomás Lindqvist',
    },
  },
  {
    change: 'pay340',
    incidents: BOTH,
    actor: 'person-1',
    actorKind: 'person',
    on: '2026-11-18',
    place: REFUNDS,
    answer: {
      kind: 'waiting',
      line: 'The new runner retries failed jobs by default. Refunds cannot move until requests are safe to repeat.',
      by: 'Tomás Lindqvist',
      waitsFor: 'pay311',
    },
  },
  {
    change: past('CHK-894', 'Rename basket fields in checkout'),
    incidents: ['inc142'],
    actor: 'person-4',
    actorKind: 'person',
    on: '2026-11-19',
    place: RETRY,
    answer: {
      kind: 'not_affected',
      line: 'A rename. The guard reads the same basket id.',
      by: 'Hannah Weiss',
    },
  },
  {
    change: past('PAY-342', 'Move the payout schedule to config'),
    incidents: ['inc142'],
    actor: 'agent-2',
    actorKind: 'agent',
    on: '2026-11-21',
    place: PAYOUTS,
    answer: {
      kind: 'not_affected',
      line: 'Only when the job starts changes. It still sends each payout once.',
      by: INES,
      confirmedBy: INES,
    },
  },
  {
    change: past('CHK-898', 'Tidy imports in the retry module'),
    incidents: ['inc142'],
    actor: 'agent-1',
    actorKind: 'agent',
    on: '2026-11-24',
    place: RETRY,
    answer: {
      kind: 'not_affected',
      line: 'Imports only. No behaviour changes.',
      by: DANIEL,
      confirmedBy: DANIEL,
    },
  },
  {
    change: past('PAY-345', 'Log payout failures with the venue id'),
    incidents: ['inc142'],
    actor: 'person-5',
    actorKind: 'person',
    on: '2026-11-26',
    place: PAYOUTS,
    answer: {
      kind: 'not_affected',
      line: 'Logging after the request. Nothing is sent again.',
      by: 'Samir Haddad',
    },
  },
  {
    change: past('CHK-901', 'Show a clearer error when a payment fails'),
    incidents: ['inc142'],
    actor: 'person-6',
    actorKind: 'person',
    on: '2026-11-30',
    place: RETRY,
    answer: {
      kind: 'not_affected',
      line: 'Changes the message shown after the guard refuses. The guard is untouched.',
      by: 'Lucía Romero',
    },
  },
  {
    change: past('PAY-348', 'Add a dry-run flag to the refund job'),
    incidents: BOTH,
    actor: 'person-3',
    actorKind: 'person',
    on: '2026-12-02',
    place: REFUNDS,
    answer: { kind: 'not_affected', line: 'A dry run sends nothing.', by: 'Priya Nair' },
  },
  {
    change: past('PAY-350', 'Update the payments client library'),
    incidents: ['inc142'],
    actor: 'agent-3',
    actorKind: 'agent',
    on: '2026-12-04',
    place: RETRY,
  },
  {
    change: 'pay352',
    incidents: ['inc142'],
    actor: 'agent-2',
    actorKind: 'agent',
    on: '2026-12-07',
    place: PAYOUTS,
    answer: {
      kind: 'plan_changed',
      line: 'Planned to retry the payout request on a timeout. Changed to ask the provider for the payout’s status before sending again.',
      // Left unconfirmed: the visitor is the named person who can stand behind it.
      by: INES,
    },
  },
  {
    change: 'chk907',
    incidents: ['inc142'],
    actor: 'agent-1',
    actorKind: 'agent',
    on: '2026-12-07',
    place: RETRY,
    answer: {
      kind: 'waiting',
      line: 'This task removes the guard. Without it, a retry charges the card again until PAY-311 ships.',
      by: DANIEL,
      waitsFor: 'pay311',
      confirmedBy: DANIEL,
    },
  },
  {
    change: 'chk911',
    incidents: ['inc142'],
    actor: 'person-2',
    actorKind: 'person',
    on: '2026-12-08',
    place: RETRY,
    answer: {
      kind: 'not_affected',
      line: 'Logging only. The guard and the single retry are unchanged.',
      by: DANIEL,
    },
  },

  // Six pieces of work ran into the restricted sore spot.
  {
    change: past('PLAT-214', 'Move ticket emails to the new queue'),
    incidents: ['inc155'],
    actor: 'person-7',
    actorKind: 'person',
    on: '2026-11-13',
    place: MAILER,
    answer: {
      kind: 'not_affected',
      line: 'The queue changes. The customer check stays in front of every send.',
      by: 'Noor Rahman',
    },
  },
  {
    change: 'plat221',
    incidents: ['inc155'],
    actor: 'person-8',
    actorKind: 'person',
    on: '2026-11-20',
    place: MAILER,
    answer: {
      kind: 'waiting',
      line: 'A resend would use the path that does not check the customer.',
      by: 'Jonas Berg',
      waitsFor: 'plat207',
    },
  },
  {
    change: past('PLAT-218', 'Add a plain-text ticket email'),
    incidents: ['inc155'],
    actor: 'agent-4',
    actorKind: 'agent',
    on: '2026-11-23',
    place: MAILER,
    answer: {
      kind: 'not_affected',
      line: 'A second template on the checked path.',
      by: INES,
      confirmedBy: INES,
    },
  },
  {
    change: past('PLAT-223', 'Cache customer lookups'),
    incidents: ['inc155'],
    actor: 'person-7',
    actorKind: 'person',
    on: '2026-11-27',
    place: MATCH,
    answer: {
      kind: 'not_affected',
      line: 'The cache is keyed by order, and the match is still verified.',
      by: 'Noor Rahman',
    },
  },
  {
    change: past('PLAT-226', 'Translate ticket emails into Spanish'),
    incidents: ['inc155'],
    actor: 'person-9',
    actorKind: 'person',
    on: '2026-12-01',
    place: MAILER,
    answer: { kind: 'not_affected', line: 'Text only.', by: 'Lucía Romero' },
  },
  {
    change: past('PLAT-229', 'Retry ticket emails that bounce'),
    incidents: ['inc155'],
    actor: 'agent-4',
    actorKind: 'agent',
    on: '2026-12-05',
    place: MAILER,
  },
];
