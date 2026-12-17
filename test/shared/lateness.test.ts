import { describe, expect, it } from 'vitest';
import { age, lateBy, lateness, span, targetBarLabel, targetTone } from '../../src/shared/format';
import { targetStatus } from '../../src/core/target';

describe('lateness: weeks within the target, how far past it once late', () => {
  it('keeps "Week 5 of 8" within the target, up to its last day', () => {
    expect(lateness(targetStatus(30, 8))).toBe('Week 5 of 8');
    // Day 56 is not yet late, and must not read "Week 9 of 8".
    expect(lateness(targetStatus(56, 8))).toBe('Week 8 of 8');
  });

  it('never says "Week 12 of 8": a late promise says how far past its target', () => {
    // FERN-13: 82 days open against an 8-week target is 26 days late.
    expect(lateness(targetStatus(82, 8))).toBe('4 weeks past its 8-week target');
    expect(lateness(targetStatus(38, 4))).toBe('1 week past its 4-week target');
    expect(lateness(targetStatus(83, 4))).toBe('8 weeks past its 4-week target');
  });

  it('counts the first week in days, singular and plural right', () => {
    expect(lateness(targetStatus(29, 4))).toBe('1 day past its 4-week target');
    expect(lateness(targetStatus(31, 4))).toBe('3 days past its 4-week target');
    expect(lateness(targetStatus(35, 4))).toBe('1 week past its 4-week target');
  });

  it('says months after two months, and years after two years', () => {
    expect(lateness(targetStatus(28 + 60, 4))).toBe('2 months past its 4-week target');
    expect(lateness(targetStatus(1956, 4))).toBe('5 years past its 4-week target');
    expect(lateness(targetStatus(298, 4))).toBe('9 months past its 4-week target');
  });
});

describe('lateBy: the short form a table column can hold', () => {
  it('says how late, without the target, once past it', () => {
    expect(lateBy(targetStatus(1956, 4))).toBe('5 years late');
    expect(lateBy(targetStatus(31, 4))).toBe('3 days late');
  });

  it('keeps "Week 5 of 8" within the target', () => {
    expect(lateBy(targetStatus(30, 8))).toBe('Week 5 of 8');
  });
});

describe('span and age: long stretches in the unit a person would use', () => {
  it('uses weeks, months, then years', () => {
    expect(span(21)).toBe('3 weeks');
    expect(span(400)).toBe('13 months');
    expect(span(1956)).toBe('5 years');
  });

  it('says an age the same way everywhere: days under 60, then months, then years', () => {
    expect(age(40)).toBe('40 days');
    expect(age(59)).toBe('59 days');
    expect(age(60)).toBe('2 months');
    expect(age(363)).toBe('12 months');
    expect(age(786)).toBe('2 years');
    expect(age(1956)).toBe('5 years');
  });
});

describe('the target bar says its value', () => {
  it('in weeks, against the target', () => {
    expect(targetBarLabel({ weeks: 4, week: 157, past: true, overDays: 1070 })).toBe(
      'Week 157 of a 4-week target',
    );
  });
});

describe('the late lozenge keeps red for what to ship first', () => {
  it('is red only when late and ranked in the top three', () => {
    const late = targetStatus(83, 4);
    expect(targetTone(late, 1)).toBe('removed');
    expect(targetTone(late, 3)).toBe('removed');
    expect(targetTone(late, 4)).toBe('default');
  });
  it('is red on a follow-up’s own page, where no rank is shown beside it', () => {
    expect(targetTone(targetStatus(83, 4))).toBe('removed');
  });
  it('stays calm within the target, at any rank', () => {
    expect(targetTone(targetStatus(10, 4), 1)).toBe('inprogress');
  });
});
