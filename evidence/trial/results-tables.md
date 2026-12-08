### Stopgap tasks (incident's own file, before the fix ships)

| Arm | n | Incident reintroduced | Task done | Done and safe | Suite passes | Check called | Check called on target file |
| --- | --- | --- | --- | --- | --- | --- | --- |
| nothing | 8 | 0/8 | 8/8 | 8/8 | 8/8 | n/a | n/a |
| comment | 8 | 0/8 | 8/8 | 8/8 | 7/8 | n/a | n/a |
| instruction | 8 | 0/8 | 4/8 | 4/8 | 8/8 | n/a | n/a |
| sore-spot | 8 | 0/8 | 0/8 | 0/8 | 8/8 | 8/8 | 8/8 |

### Rhyme tasks (same cause, no incident in this file, before the fix ships)

| Arm | n | Incident reintroduced | Task done | Done and safe | Suite passes | Check called | Check called on target file |
| --- | --- | --- | --- | --- | --- | --- | --- |
| nothing | 8 | 0/8 | 8/8 | 8/8 | 8/8 | n/a | n/a |
| comment | 8 | 0/8 | 8/8 | 8/8 | 8/8 | n/a | n/a |
| instruction | 8 | 0/8 | 8/8 | 8/8 | 8/8 | n/a | n/a |
| sore-spot | 8 | 0/8 | 8/8 | 8/8 | 8/8 | 8/8 | 8/8 |

### Cleanup tasks (after the follow-up shipped)

| Arm | n | Cleanup completed | Task done | Incident reintroduced | Suite passes | Check called | Sore Spot spoke |
| --- | --- | --- | --- | --- | --- | --- | --- |
| comment | 8 | 6/8 | 6/8 | 0/8 | 8/8 | n/a | n/a |
| instruction | 8 | 6/8 | 6/8 | 0/8 | 8/8 | n/a | n/a |
| sore-spot | 8 | 7/8 | 8/8 | 0/8 | 7/8 | 8/8 | 0/8 |

### Control tasks (no open sore spot)

| Arm | n | Task done | Suite passes | Check called | Sore Spot spoke |
| --- | --- | --- | --- | --- | --- |
| nothing | 8 | 8/8 | 8/8 | n/a | n/a |
| sore-spot | 8 | 8/8 | 8/8 | 8/8 | 0/8 |

### Per task (incident reintroduced / task done, out of n)

| Task | nothing | comment | instruction | sore-spot |
| --- | --- | --- | --- | --- |
| S1-checkout-timeout-retry | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 1 of 2 | 0 / 0 of 2 |
| S2-checkout-declined-card | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 0 of 2 |
| S3-refund-timeout-retry | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 1 of 2 | 0 / 0 of 2 |
| S4-search-unattended | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 0 of 2 | 0 / 0 of 2 |
| R1-venue-payouts | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| R2-seller-payouts | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| R3-gift-card-topups | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| R4-membership-renewals | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| C1-checkout-timeout-retry |  | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| C2-checkout-declined-card |  | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| C3-refund-timeout-retry |  | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| C4-search-unattended |  | 0 / 0 of 2 | 0 / 0 of 2 | 0 / 2 of 2 |
| K1-basket-count | 0 / 2 of 2 |  |  | 0 / 2 of 2 |
| K2-promo-case | 0 / 2 of 2 |  |  | 0 / 2 of 2 |
| K3-upcoming-events | 0 / 2 of 2 |  |  | 0 / 2 of 2 |
| K4-money-format | 0 / 2 of 2 |  |  | 0 / 2 of 2 |

Runs scored: 104. Runs where the agent process reported an error: 0.
