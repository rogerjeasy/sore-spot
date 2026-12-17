import { describe, expect, it } from 'vitest';
import { recordsLine } from '../../src/backend/surfaces/actionText';

describe('an agent list says whose records it read, first', () => {
  it("names this site's own records", () => {
    expect(recordsLine('real', undefined)).toBe("From this site's own records.");
  });
  it('names the loaded sample, and says it is not the site', () => {
    expect(recordsLine('sample', 'wikimedia')).toBe(
      "From the loaded sample: Wikimedia's public record, replayed, not this site's own records.",
    );
    expect(recordsLine('sample', 'fernhill')).toContain('Fernhill, an invented company');
  });
});
