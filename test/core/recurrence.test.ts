import { describe, expect, it } from 'vitest';
import type { Sighting } from '../../src/core/recurrence';
import {
  ALERT_LIKE,
  busiestMonth,
  cameBackAfter,
  cameBackSince,
  countEpisodes,
  EPISODE_HOURS,
  findRecurrences,
  matchedAfter,
  normalizeTitle,
} from '../../src/core/recurrence';

describe('normalizeTitle: the changing parts are taken out', () => {
  it.each([
    ['[Splunk] Login failure EID2845 on web-3', 'login failure on'],
    ['[ELK] Login failure EID9 on web-7', 'login failure on'],
    ['Billing: duplicate bills!!', 'billing duplicate bills'],
    ['  Many   spaces  ', 'many spaces'],
    ['Panne du système de paiement', 'panne du système de paiement'],
    ['INC-123 Disk full', 'disk full'],
  ])('%j reads %j', (title, key) => {
    expect(normalizeTitle(title)).toBe(key);
  });
});

const sighting = (id: string, title: string, occurredAt: string): Sighting => ({
  id,
  key: `INC-${id}`,
  title,
  occurredAt,
});

describe('findRecurrences', () => {
  const sightings = [
    sighting('1', '[A] Login failure EID1 on web-1', '2026-01-01'),
    sighting('2', '[B] Login failure EID2 on web-2', '2026-03-01'),
    sighting('3', 'Login failure EID3 on web-9', '2026-02-01'),
    sighting('4', 'Disk full on db-1', '2026-01-05'),
    sighting('5', 'Disk full on db-2', '2026-04-05'),
    sighting('6', 'Outage', '2026-01-01'),
    sighting('7', 'Outage', '2026-02-01'),
    sighting('8', 'Something once', '2026-02-01'),
  ];
  const found = findRecurrences(sightings);

  it('groups titles that read the same, the most frequent first', () => {
    expect(found.map((group) => group.count)).toEqual([3, 2]);
  });
  it('never groups a title of fewer than two words', () => {
    expect(found.some((group) => group.titleKey === 'outage')).toBe(false);
  });
  it('leaves out a title seen once', () => {
    expect(found.some((group) => group.titleKey === 'something once')).toBe(false);
  });
  it('names the group by its newest incident, and orders sightings newest first', () => {
    const [login] = found;
    expect(login).toMatchObject({
      latestKey: 'INC-2',
      firstAt: '2026-01-01',
      lastAt: '2026-03-01',
    });
    expect(login?.sightings.map((each) => each.id)).toEqual(['2', '3', '1']);
  });
  it('counts how many came back after a moment', () => {
    const [login] = found;
    expect(login && cameBackSince(login, '2026-01-15')).toBe(2);
    expect(login && cameBackSince(login, '2026-03-01')).toBe(0);
  });
});

describe('a title group that looks like one alert repeating', () => {
  const day = (n: number): string => new Date(Date.UTC(2026, 0, 1 + n)).toISOString();
  const many = (count: number, every: number) =>
    Array.from({ length: count }, (_, i) =>
      sighting(String(i), `Disk full on db-${i}`, day(i * every)),
    );

  it('is more than 20 incidents of one title within any 30 days', () => {
    expect(ALERT_LIKE).toEqual({ incidents: 20, days: 30 });
    expect(findRecurrences(many(21, 1))[0]?.alertLike).toBe(true);
    expect(findRecurrences(many(20, 1))[0]?.alertLike).toBe(false);
  });
  it('is not the same title once a fortnight for years: that is a recurrence', () => {
    expect(findRecurrences(many(60, 14))[0]?.alertLike).toBe(false);
  });
  it('counts the busiest 30 days, wherever they fall', () => {
    const quiet = many(5, 40);
    const burst = Array.from({ length: 21 }, (_, i) =>
      sighting(`b${i}`, 'Disk full on db-9', day(400 + i)),
    );
    expect(busiestMonth([...quiet, ...burst])).toBe(21);
    expect(findRecurrences([...quiet, ...burst])[0]?.alertLike).toBe(true);
  });
});

describe('repeats by title are counted as separate days, not raw alerts', () => {
  const at = (iso: string, id: string) => sighting(id, 'Disk full on db-1', iso);

  it('counts sightings within 24 hours of an episode’s first as that one episode', () => {
    expect(EPISODE_HOURS).toBe(24);
    const burst = [
      at('2026-01-01T00:00:00Z', 'a'),
      at('2026-01-01T06:00:00Z', 'b'),
      at('2026-01-01T23:59:00Z', 'c'),
      at('2026-01-02T00:00:00Z', 'd'),
      at('2026-01-05T10:00:00Z', 'e'),
    ];
    expect(countEpisodes(burst)).toBe(3);
  });

  it('does not chain a steady alert into one episode: every 12 hours for 10 days is 10 days', () => {
    const steady = Array.from({ length: 20 }, (_, i) =>
      at(new Date(Date.UTC(2026, 0, 1, 12 * i)).toISOString(), String(i)),
    );
    expect(countEpisodes(steady)).toBe(10);
  });

  it('is unchanged by the order sightings arrive in', () => {
    const shuffled = [
      at('2026-01-05T10:00:00Z', 'e'),
      at('2026-01-01T06:00:00Z', 'b'),
      at('2026-01-01T00:00:00Z', 'a'),
    ];
    expect(countEpisodes(shuffled)).toBe(2);
    expect(countEpisodes([])).toBe(0);
  });

  it('gives every group its episodes beside its raw count, and ranks groups on episodes', () => {
    const noisy = Array.from({ length: 40 }, (_, i) =>
      sighting(`n${i}`, `Login failure EID${i} on web-1`, `2026-02-01T0${i % 10}:${10 + i}:00Z`),
    );
    const real = [
      sighting('r1', 'Payments timeout in eu', '2026-01-01T00:00:00Z'),
      sighting('r2', 'Payments timeout in eu', '2026-02-01T00:00:00Z'),
      sighting('r3', 'Payments timeout in eu', '2026-03-01T00:00:00Z'),
    ];
    const [first, second] = findRecurrences([...noisy, ...real]);
    expect(first).toMatchObject({ titleKey: 'payments timeout in eu', count: 3, episodes: 3 });
    expect(second).toMatchObject({ titleKey: 'login failure on', count: 40, episodes: 1 });
  });

  it('counts what came back after a moment both ways: separate days and alerts', () => {
    const group = findRecurrences([
      at('2026-01-01T00:00:00Z', 'a'),
      at('2026-02-01T00:00:00Z', 'b'),
      at('2026-02-01T05:00:00Z', 'c'),
      at('2026-03-01T00:00:00Z', 'd'),
    ])[0];
    expect(group && cameBackAfter(group, '2026-01-15')).toEqual({ episodes: 2, alerts: 3 });
    expect(group && cameBackAfter(group, '2026-03-02')).toEqual({ episodes: 0, alerts: 0 });
  });
});

describe('the incidents behind a came-back count', () => {
  it('are those after the moment, newest first, cut at the limit', () => {
    const group = findRecurrences([
      sighting('1', 'Disk full on db-1', '2026-01-01'),
      sighting('2', 'Disk full on db-2', '2026-02-01'),
      sighting('3', 'Disk full on db-3', '2026-03-01'),
      sighting('4', 'Disk full on db-4', '2026-04-01'),
    ])[0];
    expect(group && matchedAfter(group, '2026-01-15', 2).map((each) => each.key)).toEqual([
      'INC-4',
      'INC-3',
    ]);
  });
});
