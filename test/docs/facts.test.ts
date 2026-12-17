/**
 * The docs agree with FACTS.md, and FACTS.md agrees with the code.
 *
 * FACTS.md holds every number the docs repeat. This test reads it, checks its counts against
 * manifest.yml and the code, then reads each document and fails on a number for a known fact
 * that differs, an old exposure share quoted without its baseline, or retired wording.
 *
 * The test count itself is not checked here (it would mean running the suite inside the
 * suite): after adding tests, run `npm test` and copy "Tests N passed" into FACTS.md.
 *
 * The Devpost text lives outside the repository, at ../submission/devpost.md, or wherever
 * SORE_SPOT_SUBMISSION points. It is checked when it exists and skipped otherwise.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), 'utf8');

function parseFacts(text: string): Map<string, string> {
  const facts = new Map<string, string>();
  for (const line of text.split('\n')) {
    const row = /^\|\s*`([a-z0-9_]+)`\s*\|\s*([^|]+?)\s*\|/.exec(line);
    if (row) facts.set(row[1] ?? '', (row[2] ?? '').replace(/[*`]/g, '').trim());
  }
  return facts;
}

/** Rows of the "Retired wording" table: | "phrase" | why |. */
function parseRetired(text: string): string[] {
  const section = text.split('## Retired wording')[1] ?? '';
  return [...section.matchAll(/^\|\s*"([^"]+)"\s*\|/gm)].map((m) => m[1] ?? '');
}

const factsText = read('FACTS.md');
const FACTS = parseFacts(factsText);
const fact = (id: string): string => {
  const value = FACTS.get(id);
  if (value === undefined) throw new Error(`FACTS.md has no row for ${id}`);
  return value;
};
const num = (id: string): number => Number(fact(id).replace(/[,%]/g, '').split(' ')[0]);

const WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
};
const toNumber = (word: string): number | undefined =>
  /^\d[\d,]*$/.test(word) ? Number(word.replace(/,/g, '')) : WORDS[word.toLowerCase()];

// ---------------------------------------------------------------------------------------
// FACTS.md against the code

const manifest = read('manifest.yml');

/** The lines of one top-level module in manifest.yml, such as `action` or `rovo:mcp`. */
function moduleBlock(name: string): string[] {
  const lines = manifest.split('\n');
  const start = lines.indexOf(`  ${name}:`);
  if (start === -1) throw new Error(`manifest.yml has no ${name}`);
  const end = lines.findIndex((line, i) => i > start && /^ {2}[a-z]/.test(line));
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

/** The items of the list that follows `label:` inside a block. */
function listAfter(block: string[], label: string): string[] {
  const start = block.findIndex((line) => line.trim() === `${label}:`);
  if (start === -1) throw new Error(`no ${label} list`);
  const items: string[] = [];
  for (const line of block.slice(start + 1)) {
    const item = /^\s+- ([a-z-]+)\s*$/.exec(line);
    if (!item) break;
    items.push(item[1] ?? '');
  }
  return items;
}

const keysIn = (name: string): number =>
  moduleBlock(name).filter((line) => /^ {4}- key:/.test(line)).length;

describe('FACTS.md agrees with the code', () => {
  it('counts the agent tools and modules as manifest.yml declares them', () => {
    expect(keysIn('action')).toBe(num('action_modules'));
    expect(keysIn('jira:customField')).toBe(num('custom_fields'));
    const agentActions = listAfter(moduleBlock('rovo:agent'), 'actions');
    const mcpTools = listAfter(moduleBlock('rovo:mcp'), 'tools');
    expect(agentActions).toHaveLength(num('agent_tools'));
    expect(mcpTools).toEqual(agentActions);
    expect(listAfter(moduleBlock('rovo:skill'), 'tools')).toHaveLength(num('skill_tools'));
  });

  it('names the app id and the field as manifest.yml does', () => {
    expect(manifest).toContain(`app/${fact('jira_app_id')}`);
    expect(read('bitbucket/manifest.yml')).toContain(fact('bitbucket_app_id'));
    expect(manifest).toContain(`name: '${fact('times_hit_field')}'`);
    expect(manifest).toContain(`name: '${fact('work_waiting_field')}'`);
  });

  it('counts the SQL tables and the effect tries as the code does', () => {
    const tables = read('src/backend/store/schema/tables.ts').match(/: table\('/g) ?? [];
    expect(tables).toHaveLength(num('sql_tables'));
    const effects = read('src/backend/store/ledger/effects.ts');
    expect(effects).toContain(`MAX_EFFECT_ATTEMPTS = ${fact('effect_max_attempts')};`);
    // And backfill's hits from history, as the Action and the bridge limit them.
    const pastHits = read('github/src/pastHits.mjs');
    expect(pastHits).toContain(`DEFAULT_HISTORY_DAYS = ${fact('history_days')};`);
    expect(pastHits).toContain(`MAX_HISTORY_DAYS = ${fact('history_days_max')};`);
    expect(pastHits).toContain(`CHANGES_PER_REQUEST = ${fact('history_changes_per_request')};`);
    const bridgeHits = read('src/shared/bridge/historyHits.ts');
    expect(bridgeHits).toContain(`MAX_HISTORY_DAYS = ${fact('history_days_max')};`);
    expect(bridgeHits).toContain(`MAX_HIT_CHANGES = ${fact('history_changes_per_request')};`);
  });
});

// ---------------------------------------------------------------------------------------
// The documents against FACTS.md

type Rule = { name: string; pattern: RegExp; allowed: () => number[] };

const RULES: Rule[] = [
  {
    name: 'test count',
    pattern: /\b(\d[\d,]{2,})\s+(?:vitest\s+)?tests\b/gi,
    allowed: () => [num('tests')],
  },
  {
    name: 'agent tools',
    pattern: /\b(\w+)\s+(?:MCP\s+|agent\s+|skill\s+)?tools\b/gi,
    allowed: () => [num('agent_tools'), num('skill_tools')],
  },
  {
    name: 'agent actions',
    pattern: /\b(\w+)\s+(?:Rovo\s+)?(?:agent\s+)?(?:`action`s|actions)\b/gi,
    allowed: () => [num('agent_tools'), num('action_modules')],
  },
  {
    name: 'action modules',
    pattern: /`action`\s*×\s*(\d+)/g,
    allowed: () => [num('agent_tools'), num('action_modules')],
  },
  {
    name: 'SQL tables',
    pattern: /\b(\d+)\s+(?:SQL\s+)?tables\b/gi,
    allowed: () => [num('sql_tables')],
  },
  {
    name: 'trial runs',
    pattern: /\b(\d{3})\s+(?:headless\s+)?(?:Claude Code\s+)?runs\b/gi,
    allowed: () => [num('trial_runs'), num('trial1_runs'), num('trial2_runs')],
  },
  {
    name: 'cleanups of 14',
    pattern: /\b(\w+)\*{0,2}\s+of\s+14\b/gi,
    allowed: () => [num('cleanup_sore_spot'), num('cleanup_comment'), num('cleanup_instruction')],
  },
  {
    name: 'before the fix, of 16',
    pattern: /\b(\w+)\*{0,2}\s+of\s+16\b/gi,
    allowed: () => [
      num('before_fix_sore_spot_trial2'),
      num('before_fix_nothing_trial2'),
      num('reintroduced_sore_spot_trial2'),
      8,
      16,
    ],
  },
  {
    name: 'Wikimedia world changes',
    pattern: /\b(\d+)\s+real\s+(?:later\s+)?changes\b/gi,
    allowed: () => [num('wikimedia_world_changes')],
  },
  {
    name: 'Wikimedia world incidents',
    pattern: /\b(\w+)\s+real\s+incidents\b/gi,
    allowed: () => [num('wikimedia_world_incidents')],
  },
];

const RATIO_FACTS = [
  'after_close_rr_open',
  'after_close_rr_after',
  'after_close_r',
  'after_close_r_busy_out',
  'baseline_rr',
  'baseline_rr_wikimedia',
  'baseline_rr_gitlab',
  'baseline_rr_recent',
  'baseline_rr_busy_out',
  'exposure_rr',
  'exposure_rr_recent',
];
const OLD_SHARES = [
  'replay_wikimedia_exposure',
  'replay_wikimedia_exposure_60d',
  'replay_gitlab_exposure',
  'replay_gitlab_exposure_60d',
];

function ruleProblems(text: string): string[] {
  const problems: string[] = [];
  for (const rule of RULES) {
    for (const match of text.matchAll(rule.pattern)) {
      const value = toNumber(match[1] ?? '');
      if (value === undefined) continue;
      if (!rule.allowed().includes(value)) problems.push(`${rule.name}: "${match[0]}"`);
    }
  }
  return problems;
}

function evidenceProblems(text: string): string[] {
  const problems: string[] = [];
  const ratios = RATIO_FACTS.map(num).concat(1);
  for (const match of text.matchAll(/\b(\d+(?:\.\d+)?)\s?×/g))
    if (!ratios.includes(Number(match[1]))) problems.push(`ratio: "${match[0]}"`);
  for (const match of text.matchAll(/95% CI (\d+\.\d+)\s*[–-]\s*(\d+\.\d+)/g)) {
    const known = [fact('baseline_ci'), '2.0–7.1', '1.7–3.2', fact('after_close_ci')];
    if (!known.includes(`${match[1]}–${match[2]}`)) problems.push(`CI: "${match[0]}"`);
  }
  for (const id of OLD_SHARES) {
    const share = fact(id);
    for (let at = text.indexOf(share); at !== -1; at = text.indexOf(share, at + 1)) {
      const near = text.slice(Math.max(0, at - 600), at + 600);
      if (!/baseline|matched/i.test(near)) problems.push(`${share} without its baseline nearby`);
    }
  }
  return problems;
}

function idProblems(text: string): string[] {
  const ids = [fact('jira_app_id'), fact('bitbucket_app_id')];
  return [
    ...text.matchAll(/console\/install\/([0-9a-f-]{36})/g),
    ...text.matchAll(/App ID:?\*{0,2}\s*`([0-9a-f-]{36})`/gi),
  ]
    .filter((m) => !ids.includes(m[1] ?? ''))
    .map((m) => `app id: ${m[1]}`);
}

function retiredProblems(text: string): string[] {
  const lower = text.toLowerCase();
  return parseRetired(factsText)
    .filter((phrase) => lower.includes(phrase.toLowerCase()))
    .map((phrase) => `retired wording: "${phrase}"`);
}

const problemsIn = (text: string): string[] => [
  ...ruleProblems(text),
  ...evidenceProblems(text),
  ...idProblems(text),
  ...retiredProblems(text),
];

const submission =
  process.env.SORE_SPOT_SUBMISSION ?? fileURLToPath(new URL('../submission/devpost.md', root));
const DOCS = [
  'README.md',
  ...readdirSync(new URL('docs/', root))
    .filter((f) => f.endsWith('.md'))
    .map((f) => `docs/${f}`),
  'github/README.md',
  'demo/README.md',
  'friction.md',
  'PRIVACY.md',
];

describe('the docs agree with FACTS.md', () => {
  it('FACTS.md has the rows the checks need', () => {
    expect(FACTS.size).toBeGreaterThan(30);
    expect(parseRetired(factsText).length).toBeGreaterThan(3);
  });

  it.each(DOCS)('%s', (path) => {
    expect(problemsIn(read(path))).toEqual([]);
  });

  // Always run, so the test count is the same with or without the submission folder.
  it('the Devpost text (../submission/devpost.md), when it is there', () => {
    if (!existsSync(submission)) return;
    expect(problemsIn(readFileSync(submission, 'utf8'))).toEqual([]);
  });

  it('catches the mistakes it is for', () => {
    // 808 tests twice (the count, and retired wording), ten tools twice, × 10, 21 tables.
    expect(problemsIn('808 tests, ten tools, `action` × 10, 21 tables')).toHaveLength(6);
    expect(problemsIn('fix files were changed again in 86.5% of cases')).toHaveLength(1);
    expect(problemsIn('86.5% of cases, only 1.3× matched files')).toEqual([]);
    expect(problemsIn('a 3.1× risk, 95% CI 1.1–2.2')).toHaveLength(2);
    expect(problemsIn('Run into (30 days)')).toHaveLength(1);
  });
});
