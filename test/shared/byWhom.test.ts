import { describe, expect, it } from 'vitest';
import { byWhom } from '../../src/shared/format';

describe('byWhom', () => {
  it('names people and agents when both ran into it', () => {
    expect(byWhom(6, 3)).toBe('by 6 people and 3 agents');
  });
  it('leaves out agents when none did', () => {
    expect(byWhom(1, 0)).toBe('by 1 person');
  });
  it('leaves out people when only agents did', () => {
    expect(byWhom(0, 2)).toBe('by 2 agents');
  });
  it('still says something when nobody did', () => {
    expect(byWhom(0, 0)).toBe('by 0 people');
  });
});
