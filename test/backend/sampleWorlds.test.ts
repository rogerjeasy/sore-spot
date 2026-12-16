/**
 * The sample worlds hold together: every record they name exists, every day is on or before
 * the day the story stops. The Wikimedia replay also cites a public source for every record,
 * names nobody, and says on screen only what its data says.
 */
import { describe, expect, it } from 'vitest';
import { WIKIMEDIA } from '../../src/backend/sample/data/wikimedia';
import { MERGED } from '../../src/backend/sample/data/wikimediaMerged';
import { describe as describeIssue, pastIssues, refOf } from '../../src/backend/sample/jiraRecords';
import type { SampleIssue, SampleWorld } from '../../src/backend/sample/types';
import { isSampleWorldId, SAMPLE_WORLDS, sampleWorldOf } from '../../src/backend/sample/worlds';
import { SAMPLE_WORLD_WORDS } from '../../src/shared/sampleWorldWords';

const WORLDS = Object.values(SAMPLE_WORLDS);
const allIssues = (world: SampleWorld): SampleIssue[] => [...world.issues, ...pastIssues(world)];
const byRef = (world: SampleWorld) => new Map(allIssues(world).map((issue) => [issue.ref, issue]));
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Every day a world names, with what it belongs to. */
function daysOf(world: SampleWorld): Array<[string, string]> {
  const days: Array<[string, string | undefined]> = [
    ...allIssues(world).flatMap((issue): Array<[string, string | undefined]> => [
      [`${issue.ref} created`, issue.createdOn],
      [`${issue.ref} done`, issue.doneOn],
    ]),
    ...world.soreSpots.flatMap((spot): Array<[string, string | undefined]> => [
      [`${spot.incident} occurred`, spot.occurredOn],
      [`${spot.incident} proposed`, spot.proposedOn],
      [`${spot.incident} opened`, spot.openedOn],
      [`${spot.incident} healed`, spot.healedOn],
      ...spot.roles.map((role): [string, string | undefined] => [
        `${role.ref} deployed`,
        role.deployedOn,
      ]),
    ]),
    ...world.touches.map((touch): [string, string] => [`touch ${refOf(touch.change)}`, touch.on]),
  ];
  return days.filter((entry): entry is [string, string] => entry[1] !== undefined);
}

describe.each(WORLDS.map((world) => [world.id, world] as const))('the %s world', (_id, world) => {
  const records = byRef(world);
  const has = (ref: string) => records.has(ref);

  it('names only records it defines', () => {
    const named = [
      ...world.soreSpots.flatMap((spot) => [spot.incident, ...spot.roles.map((role) => role.ref)]),
      ...world.touches.flatMap((touch) => [refOf(touch.change), ...touch.incidents]),
      ...world.touches.flatMap((touch) => (touch.answer?.waitsFor ? [touch.answer.waitsFor] : [])),
      world.firstCheck.change,
      world.firstHeal,
      ...(world.agentAnswer ? [world.agentAnswer] : []),
      ...world.checkExamples.flatMap((example) => (example.change ? [example.change] : [])),
    ];
    expect(named.filter((ref) => !has(ref))).toEqual([]);
  });

  it('gives every record its own name and story key', () => {
    const issues = allIssues(world);
    expect(new Set(issues.map((issue) => issue.ref)).size).toBe(issues.length);
    expect(new Set(issues.map((issue) => issue.storyKey)).size).toBe(issues.length);
  });

  it('has every day on or before the day its story stops', () => {
    const days = daysOf(world);
    expect(days.filter(([, day]) => !DAY.test(day))).toEqual([]);
    expect(days.filter(([, day]) => day > world.storyToday)).toEqual([]);
  });

  it('touches only its sore spots, at their files, once per change', () => {
    const incidents = new Set(world.soreSpots.map((spot) => spot.incident));
    for (const touch of world.touches) {
      expect(touch.incidents.every((incident) => incidents.has(incident))).toBe(true);
      const spots = world.soreSpots.filter((spot) => touch.incidents.includes(spot.incident));
      const places = spots.map((spot) => [...spot.files, ...spot.rhymes].map((file) => file.path));
      expect(places.every((paths) => paths.includes(touch.place))).toBe(true);
    }
    const changes = world.touches.map((touch) => refOf(touch.change));
    expect(new Set(changes).size).toBe(changes.length);
  });

  it('heals a sore spot only when every follow-up of it was done by then', () => {
    for (const spot of world.soreSpots.filter((each) => each.state === 'healed')) {
      const healedOn = spot.healedOn ?? '';
      for (const role of spot.roles.filter((each) => each.role === 'follow_up')) {
        const followUp = records.get(role.ref);
        expect(followUp?.status).toBe('done');
        expect((followUp?.doneOn ?? '9999') <= healedOn).toBe(true);
      }
    }
  });

  it('offers files and examples from its own repository', () => {
    const known = new Set(world.files.map((file) => file.path));
    const used = world.soreSpots.flatMap((spot) => spot.files.map((file) => file.path));
    expect(used.filter((path) => !known.has(path))).toEqual([]);
    expect(known.has(world.firstCheck.path)).toBe(true);
    expect(world.checkExamples.filter((example) => !known.has(example.path))).toEqual([]);
  });

  it('ends every Jira description with what the world is', () => {
    for (const issue of allIssues(world)) {
      expect(describeIssue(world, issue)).toContain('Sample data for Sore Spot');
    }
  });
});

describe('choosing a world', () => {
  it('knows its worlds by id, and a job that names none is Fernhill', () => {
    expect(isSampleWorldId('wikimedia')).toBe(true);
    expect(isSampleWorldId('toString')).toBe(false);
    expect(isSampleWorldId(undefined)).toBe(false);
    expect(sampleWorldOf(undefined).id).toBe('fernhill');
    expect(sampleWorldOf('wikimedia')).toBe(WIKIMEDIA);
  });

  it('keeps the worlds apart in Jira', () => {
    const [first, second] = WORLDS;
    expect(first?.project.name).not.toBe(second?.project.name);
    const keys = WORLDS.flatMap((world) => world.project.keys);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('the Wikimedia replay', () => {
  const issues = allIssues(WIKIMEDIA);
  const SOURCE =
    /https:\/\/(wikitech\.wikimedia\.org|gerrit\.wikimedia\.org|phabricator\.wikimedia\.org)\//;

  it('cites a public source in every description, of the right kind', () => {
    for (const issue of issues) {
      const description = issue.description ?? '';
      expect(description, issue.ref).toMatch(SOURCE);
      if (issue.kind === 'incident')
        expect(description).toContain('https://wikitech.wikimedia.org/');
      if (issue.storyKey.startsWith('T'))
        expect(description).toContain(`phabricator.wikimedia.org/${issue.storyKey}`);
      if (issue.storyKey.startsWith('Gerrit ')) {
        const change = issue.storyKey.slice('Gerrit '.length);
        expect(description).toContain(`gerrit.wikimedia.org/r/c/operations/puppet/+/${change}`);
      }
    }
  });

  it('says on every record that it is a replay, not Wikimedia’s own', () => {
    const footer = WIKIMEDIA.footer(issues[0] as SampleIssue);
    expect(footer).toContain('replayed as of 12 February 2020');
    expect(footer).toContain('Not made or endorsed by Wikimedia');
    expect(WIKIMEDIA.project.description).toContain('Not made or endorsed by Wikimedia');
    expect(WIKIMEDIA.storyToday).toBe('2020-02-12');
  });

  it('names nobody, and asks nobody: no answers, no agents, no owners', () => {
    expect(WIKIMEDIA.touches.every((touch) => /^Contributor \d+$/.test(touch.actor))).toBe(true);
    expect(WIKIMEDIA.touches.every((touch) => touch.actorKind === 'person' && !touch.answer)).toBe(
      true,
    );
    expect(WIKIMEDIA.agentAnswer).toBeUndefined();
    expect(new Set(WIKIMEDIA.soreSpots.map((spot) => spot.owner))).toEqual(
      new Set(['Owner not named']),
    );
    expect(issues.every((issue) => issue.owner === undefined)).toBe(true);
  });

  it('loads each real change as done on the day it merged', () => {
    for (const touch of WIKIMEDIA.touches) {
      const change = issues.find((issue) => issue.ref === refOf(touch.change));
      const number = Number(change?.storyKey.replace('Gerrit ', ''));
      expect(MERGED[number]?.[0]).toBe(touch.on);
      expect(change?.status).toBe('done');
      expect(change?.doneOn).toBe(touch.on);
    }
  });

  it('says on Start here exactly what its run-ins hold', () => {
    const people = new Set(WIKIMEDIA.touches.map((touch) => touch.actor));
    const varnish = WIKIMEDIA.touches.filter((touch) => touch.incidents.includes('varnish'));
    const words = SAMPLE_WORLD_WORDS.wikimedia;
    expect(words.about).toContain(`the ${WIKIMEDIA.touches.length} real changes`);
    expect(words.about).toContain(`by ${people.size} people`);
    expect(words.about).toContain(
      `${WIKIMEDIA.soreSpots.length === 5 ? 'Five' : '?'} real incidents`,
    );
    expect(words.board).toContain(`${new Set(varnish.map((touch) => touch.actor)).size} people`);
    expect(words.board).toContain(`${varnish.length} times`);
  });

  it('puts T216140 first on the board: the most run-ins in the last 30 days', () => {
    const DAY_MS = 86_400_000;
    const since = new Date(`${WIKIMEDIA.storyToday}T12:00:00Z`).getTime() - 30 * DAY_MS;
    const recent = WIKIMEDIA.touches.filter(
      (touch) => new Date(`${touch.on}T12:00:00Z`).getTime() >= since,
    );
    const open = WIKIMEDIA.soreSpots.filter((spot) => spot.state === 'open');
    const runInto = open.flatMap((spot) =>
      spot.roles
        .filter(
          (role) => role.role === 'follow_up' && byRef(WIKIMEDIA).get(role.ref)?.status !== 'done',
        )
        .map((role) => ({
          ref: role.ref,
          count: recent.filter((touch) => touch.incidents.includes(spot.incident)).length,
        })),
    );
    const [first, second] = [...runInto].sort((a, b) => b.count - a.count);
    expect(first?.ref).toBe(WIKIMEDIA.firstHeal);
    expect(first?.count).toBeGreaterThan(second?.count ?? 0);
    expect(byRef(WIKIMEDIA).get('t216140')?.priority).toBe('Low');
  });

  it('heals the varnish sore spot alone when T216140 ships, and keeps the check on its file', () => {
    const healsWith = WIKIMEDIA.soreSpots.filter((spot) =>
      spot.roles.some((role) => role.ref === WIKIMEDIA.firstHeal),
    );
    expect(healsWith.map((spot) => spot.incident)).toEqual(['varnish']);
    const covering = WIKIMEDIA.soreSpots.filter((spot) =>
      spot.files.some((file) => file.path === WIKIMEDIA.firstCheck.path),
    );
    expect(covering.map((spot) => spot.incident)).toEqual(['varnish']);
    const varnish = byRef(WIKIMEDIA).get('varnish');
    expect(['High', 'Highest']).toContain(varnish?.priority);
  });

  it('leaves the change to check in review on the replay day', () => {
    const change = byRef(WIKIMEDIA).get(WIKIMEDIA.firstCheck.change);
    expect(change?.status).toBe('in_progress');
    expect(change?.createdOn).toBe(WIKIMEDIA.storyToday);
  });

  it('uses the GitHub mirror’s name for its repository', () => {
    expect(WIKIMEDIA.repository).toBe('wikimedia/operations-puppet');
  });
});
