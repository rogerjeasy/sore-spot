/** Fernhill Tickets, the sample world. Everything here is sample data, invented for the demo. */
import type { SampleWorld } from '../types';
import { FERNHILL_ISSUES } from './fernhillIssues';
import { FERNHILL_SORE_SPOTS } from './fernhillSoreSpots';
import { FERNHILL_TOUCHES } from './fernhillTouches';

export const FERNHILL: SampleWorld = {
  id: 'fernhill',
  project: {
    name: 'Fernhill Tickets (sample)',
    keys: ['FERN', 'FHT', 'FERNS', 'SSFERN'],
    description:
      'Sample data for Sore Spot. Fernhill Tickets is an invented company. Remove it from "Start here" in Sore Spot.',
  },
  repository: 'fernhill/tickets',
  storyToday: '2026-12-09',
  footer: (issue) =>
    `Sample data for Sore Spot. Fernhill Tickets is an invented company; in its story this is ${issue.storyKey}.`,
  services: ['Checkout', 'Payments', 'Promotions', 'Search', 'Ticket email', 'Venue maps'],
  files: [
    { path: 'services/checkout/payment_retry.py', label: 'Checkout payment retry' },
    { path: 'services/checkout/basket.py', label: 'Basket' },
    { path: 'jobs/refunds.py', label: 'Refund job' },
    { path: 'jobs/venue_payouts.py', label: 'Venue payouts job' },
    { path: 'services/email/ticket_mailer.py', label: 'Ticket mailer' },
    { path: 'services/email/customer_match.py', label: 'Customer match' },
    { path: 'services/promotions/apply_code.py', label: 'Promo code application' },
    { path: 'services/search/index_rebuild.py', label: 'Search index rebuild' },
    { path: 'web/venue_map/loader.ts', label: 'Venue map loader' },
    { path: 'docs/runbooks/payments.md', label: 'Payments runbook' },
  ],
  issues: FERNHILL_ISSUES,
  soreSpots: FERNHILL_SORE_SPOTS,
  touches: FERNHILL_TOUCHES,
  firstCheck: { change: 'pay360', path: 'jobs/venue_payouts.py' },
  checkExamples: [
    {
      change: 'pay360',
      path: 'jobs/venue_payouts.py',
      note: 'No incident ever happened in this file, but it repeats payment requests like the code behind the double charges did.',
    },
    {
      change: 'chk907',
      path: 'services/checkout/payment_retry.py',
      note: 'This task would remove the stopgap that stops customers being charged twice.',
    },
    {
      path: 'services/search/index_rebuild.py',
      note: 'No work item: a trial check. The search sore spot speaks, and nothing is counted.',
    },
    {
      path: 'services/promotions/apply_code.py',
      note: 'Its sore spot healed when the fix shipped, so the check stays quiet.',
    },
  ],
  agentAnswer: 'pay352',
  firstHeal: 'pay311',
};
