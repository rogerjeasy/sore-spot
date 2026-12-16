/** Start here offers the real record first, and each world's steps name its own records. */
import { describe, expect, it } from 'vitest';
import {
  SAMPLE_WORLD_ORDER,
  SAMPLE_WORLD_WORDS,
  sampleNoteOf,
  wordsOfWorld,
} from '../../src/shared/sampleWorldWords';
import { renderForAgent } from '../../src/shared/agentText';
import { incidentDate, incidentTitle } from '../../src/shared/format';

describe('the sample worlds on Start here', () => {
  it('offers the real public record first, and the invented company second', () => {
    expect(SAMPLE_WORLD_ORDER).toEqual(['wikimedia', 'fernhill']);
    expect(SAMPLE_WORLD_WORDS.wikimedia.load).toContain('Wikimedia');
    expect(SAMPLE_WORLD_WORDS.fernhill.load).toContain('Fernhill Tickets');
  });

  it('puts the keys Jira gave into the steps', () => {
    for (const world of SAMPLE_WORLD_ORDER) {
      expect(SAMPLE_WORLD_WORDS[world].check('WMR-90')).toContain('WMR-90');
      expect(SAMPLE_WORLD_WORDS[world].deploy('WMR-7')).toContain('WMR-7');
    }
  });

  it('says the replay is a replay: a real day, a demo deployment, nobody endorsing it', () => {
    const words = SAMPLE_WORLD_WORDS.wikimedia;
    expect(words.about).toContain('replayed as of 12 February 2020');
    expect(words.about).toContain('Not made or endorsed by Wikimedia');
    expect(words.deploy('WMR-7')).toContain('demo of what would happen');
    expect(words.tag).toBe('Public record, replayed');
  });

  it('reads a status written before there were two worlds as Fernhill', () => {
    expect(wordsOfWorld(undefined)).toBe(SAMPLE_WORLD_WORDS.fernhill);
  });

  it('tells an agent which sample world the records belong to, never the wrong one', () => {
    expect(sampleNoteOf('wikimedia')).toContain('Wikimedia’s public incident record');
    expect(sampleNoteOf('wikimedia')).not.toContain('Fernhill');
    expect(sampleNoteOf('fernhill')).toContain('Fernhill Tickets is an invented company');
    const text = renderForAgent({
      outcome: 'nothing',
      cards: [],
      moreCount: 0,
      rehearsal: true,
      matchedByPathOnly: false,
      sample: { world: 'wikimedia' },
    });
    expect(text).toContain('replayed as of 12 February 2020');
    expect(text).not.toContain('Fernhill');
  });
});

describe('a replayed incident is dated by its real day', () => {
  const varnish = {
    title: 'Varnish redirected every upload and maps request (real date: 11 February 2019)',
    occurredAt: '2025-12-15T12:00:00.000Z',
  };

  it('leads with the real date and drops the moved one and the note', () => {
    expect(incidentDate(varnish)).toBe('11 February 2019');
    expect(incidentDate(varnish, true)).toBe('11 February 2019');
    expect(incidentTitle(varnish)).toBe('Varnish redirected every upload and maps request');
  });

  it('dates any other incident by its own date', () => {
    const own = { title: 'Bills sent twice', occurredAt: '2026-03-02T10:00:00.000Z' };
    expect(incidentDate(own)).toBe('2 March 2026');
    expect(incidentTitle(own)).toBe('Bills sent twice');
  });
});
