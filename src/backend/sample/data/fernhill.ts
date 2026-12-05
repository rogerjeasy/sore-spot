/** Fernhill Tickets, the sample world. Everything here is sample data, invented for the demo. */
import type { SampleWorld } from '../types';
import { FERNHILL_ISSUES } from './fernhillIssues';
import { FERNHILL_SORE_SPOTS } from './fernhillSoreSpots';
import { FERNHILL_TOUCHES } from './fernhillTouches';

export const FERNHILL: SampleWorld = {
  project: {
    name: 'Fernhill Tickets (sample)',
    keys: ['FERN', 'FHT', 'FERNS', 'SSFERN'],
    description:
      'Sample data for Sore Spot. Fernhill Tickets is an invented company. Remove it from "Start here" in Sore Spot.',
  },
  repository: 'fernhill/tickets',
  storyToday: '2026-12-09',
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
  agentAnswer: 'pay352',
  firstHeal: 'pay311',
};
