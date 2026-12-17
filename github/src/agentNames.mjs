// @ts-check
/**
 * The names coding agents go by on GitHub: the accounts they open pull requests and push
 * commits as, the names and addresses they sign commits with, and the automation that is
 * known not to be one. Matched whole, never as a word inside a person's name: "Jules Martin"
 * or an address at claude-shannon.example is a person.
 *
 * The Bitbucket app reads the same rules (bitbucket/src/backend/agent.ts), through
 * agentNames.d.mts.
 */

/** Accounts, lower case, without "[bot]". */
const AGENT_LOGINS = new Set([
  'copilot',
  'copilot-swe-agent',
  'devin-ai-integration',
  'cursor',
  'cursoragent',
  'claude',
  'codex',
  'chatgpt-codex-connector',
  'openhands',
  'openhands-agent',
  'openhands-ai',
  'google-labs-jules',
  'sweep-ai',
]);

/** The names agents sign commits with, lower case. */
const AGENT_NAMES = new Set(['claude', 'claude code', 'copilot', 'cursor agent', 'devin ai']);

/** The addresses agents sign commits with. */
const AGENT_EMAILS = new Set([
  'noreply@anthropic.com',
  'cursoragent@cursor.com',
  'openhands@all-hands.dev',
  'devin-ai-integration[bot]@users.noreply.github.com',
]);

/**
 * Automation that is not a coding agent: its pull requests count as a person's, unless a
 * commit says otherwise. Any other bot that opens a pull request is "unknown".
 */
export const NOT_AGENTS = ['dependabot[bot]', 'renovate[bot]', 'github-actions[bot]'];

/** "Copilot", "copilot-swe-agent[bot]": the account, as the lists above hold it. */
const loginOf = (login = '') =>
  login
    .trim()
    .toLowerCase()
    .replace(/\[bot\]$/, '');

/** @param {string | undefined} login */
export const isAgentLogin = (login) => AGENT_LOGINS.has(loginOf(login));

/** @param {string | undefined} login */
export const isNotAnAgent = (login) => NOT_AGENTS.includes((login ?? '').trim().toLowerCase());

/** GitHub's no-reply address names the account: "198982749+Copilot@users.noreply.github.com". */
const NO_REPLY = /^(?:\d+\+)?(.+)@users\.noreply\.github\.com$/;

/**
 * A commit's signature: the name and address its author or committer gave.
 * @param {{ name?: string, email?: string } | null | undefined} signature
 */
export function signedByAgent(signature) {
  const name = (signature?.name ?? '').trim().toLowerCase();
  const email = (signature?.email ?? '').trim().toLowerCase();
  if (AGENT_NAMES.has(name) || isAgentLogin(name) || name.endsWith('(aider)')) return true;
  if (AGENT_EMAILS.has(email)) return true;
  const account = NO_REPLY.exec(email)?.[1];
  return account !== undefined && isAgentLogin(account);
}

/** The coding agents known by the name or address their Co-authored-by trailer gives. */
const AGENTS = /\b(claude|copilot|cursor|devin|codex|aider|gemini|jules|openhands|sweep)\b/i;

const TRAILER = /^co-authored-by:(.*)$/gim;

/**
 * A Co-authored-by trailer names a known agent. A name only mentioned in the message does not.
 * @param {string} message
 * @returns {boolean}
 */
export const namesAnAgent = (message) =>
  [...message.matchAll(TRAILER)].some((trailer) => AGENTS.test(trailer[1] ?? ''));
