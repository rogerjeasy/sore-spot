import { describe, expect, it } from 'vitest';
import { age, lateness, span } from '../../src/shared/format';
import { targetStatus } from '../../src/core/target';

describe('lateness: a promise is counted in weeks until that stops reading plainly', () => {
  it('keeps "Week 6 of 4" within three times the target', () => {
    expect(lateness(targetStatus(38, 4))).toBe('Week 6 of 4');
    expect(lateness(targetStatus(83, 4))).toBe('Week 12 of 4');
  });

  it('says years or months past the target beyond that', () => {
    expect(lateness(targetStatus(1956, 4))).toBe('5 years past its 4-week target');
    expect(lateness(targetStatus(298, 4))).toBe('9 months past its 4-week target');
  });
});

describe('span and age: long stretches in the unit a person would use', () => {
  it('uses weeks, months, then years', () => {
    expect(span(21)).toBe('3 weeks');
    expect(span(400)).toBe('13 months');
    expect(span(1956)).toBe('5 years');
  });

  it('keeps an age in days for the first year', () => {
    expect(age(171)).toBe('171 days');
    expect(age(1956)).toBe('5 years');
  });
});
