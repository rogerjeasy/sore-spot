/**
 * Evidence E1 is read by Jira's search, which answers each clause on its own: "some deployment
 * of this work item is to production" and "some deployment succeeded" may be two different
 * deployments (staging successful, production failed). So a hit is only a candidate. Here is
 * the rule that confirms one: a verdict is given only when the records could not give another
 * under the graph's rule (src/core/chain.ts, productionVerdict), in whatever order they came.
 * Otherwise there is no verdict, and the follow-up keeps waiting for a clearer record.
 */

/** What Jira's search says of one work item's deployment records, clause by clause. */
export interface SearchFacts {
  /** Some deployment is to a production environment. */
  production: boolean;
  /** Some deployment succeeded. */
  successful: boolean;
  /** Some deployment was rolled back. */
  rolledBack: boolean;
  /** Every deployment is to a production environment. */
  onlyProduction: boolean;
  /** Every deployment succeeded. */
  onlySuccessful: boolean;
}

export type SearchVerdict = 'successful' | 'rolled_back';

/**
 * Deployed: a production deployment succeeded and none was rolled back, and either every
 * deployment is to production or every one succeeded. Then the success is production's.
 */
function isDeployed(facts: SearchFacts): boolean {
  if (!facts.production || !facts.successful || facts.rolledBack) return false;
  return facts.onlyProduction || facts.onlySuccessful;
}

/** Rolled back: every deployment is to production, one was rolled back, and none succeeded. */
const isRolledBack = (facts: SearchFacts): boolean =>
  facts.production && facts.rolledBack && !facts.successful && facts.onlyProduction;

export function searchVerdict(facts: SearchFacts): SearchVerdict | undefined {
  if (isDeployed(facts)) return 'successful';
  if (isRolledBack(facts)) return 'rolled_back';
  return undefined;
}

/**
 * Withheld: some deployment is to production and some succeeded, yet the rule gives no verdict,
 * as with a mixed history. The search cannot tell whether production's succeeded; a person who
 * knows can say so (E4), and the panel says why the follow-up still waits.
 */
export const isWithheld = (facts: SearchFacts): boolean =>
  facts.production && facts.successful && searchVerdict(facts) === undefined;
