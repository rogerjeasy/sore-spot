/** The pages as tabs: every path opens under one tab, and the route ids stay as they were. */
import { describe, expect, it } from 'vitest';
import { ALIASES, PAGES, ROUTE, tabOf } from '../../src/frontend/links';

describe('the page tabs', () => {
  it('keeps the four routes, in tab order', () => {
    expect(PAGES.map((page) => page.route)).toEqual(['/start', '/board', '/check', '/rules']);
    expect(PAGES.map((page) => page.title)).toEqual([
      'Start here',
      'Follow-ups',
      'Check a change',
      'Settings',
    ]);
  });

  it('opens each page under its own tab, and a review or follow-up under Follow-ups', () => {
    expect(tabOf(ROUTE.start)).toBe(0);
    expect(tabOf(ROUTE.board)).toBe(1);
    expect(tabOf(ROUTE.check)).toBe(2);
    expect(tabOf(ROUTE.rules)).toBe(3);
    expect(tabOf(ROUTE.review('s1'))).toBe(1);
    expect(tabOf(ROUTE.followUp('f1'))).toBe(1);
    expect(tabOf(ROUTE.proposals)).toBe(1);
    expect(tabOf('/')).toBe(0);
    expect(tabOf('')).toBe(0);
  });

  it('opens Settings at /settings too, and Follow-ups at /follow-ups, under their own tabs', () => {
    expect(ALIASES).toEqual({ '/settings': ROUTE.rules, '/follow-ups': ROUTE.board });
    expect(tabOf('/settings')).toBe(3);
    expect(tabOf('/follow-ups')).toBe(1);
  });
});
