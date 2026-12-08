import { describe, expect, it } from 'vitest';
import type { Sighting } from '../../src/core/recurrence';
import { cameBackSince, findRecurrences, normalizeTitle } from '../../src/core/recurrence';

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
