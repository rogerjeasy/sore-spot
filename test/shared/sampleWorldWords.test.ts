/** Start here offers the real record first, and each world's steps name its own records. */
import { describe, expect, it } from 'vitest';
import {
  SAMPLE_WORLD_ORDER,
  SAMPLE_WORLD_WORDS,
  exampleButtons,
  exampleNote,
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
    expect(words.tag).toBe('Wikimedia’s public record, replayed');
  });

  it('gives the Wikimedia sample one name everywhere: Wikimedia’s public record', () => {
    const words = SAMPLE_WORLD_WORDS.wikimedia;
    const said = [
      words.load,
      words.title,
      words.orTitle,
      words.switchName,
      words.tag,
      words.board,
      words.check('WMR-27'),
      words.deploy('WMR-6'),
      ...words.walk({}).map((step) => step.line),
      ...words.walk({ shipped: true }).map((step) => step.line),
    ];
    for (const line of said)
      expect(line).not.toMatch(/real record|real public record|Public record:/);
    for (const line of [words.load, words.title, words.orTitle, words.switchName])
      expect(line).toContain('Wikimedia’s public record');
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

describe('the steps follow the sample as it stands', () => {
  const keys = { change: 'WMR-27', followUp: 'WMR-6' };

  it('calls T216140 first and asks for a deployment while it is still open', () => {
    const [first, , third] = SAMPLE_WORLD_WORDS.wikimedia.walk(keys);
    expect(first.line).toContain('T216140 is first on Follow-ups');
    expect(third.title).toBe('Ship the follow-up');
  });

  it('says T216140 shipped once its sore spot healed, and points at what shipping changed', () => {
    const steps = SAMPLE_WORLD_WORDS.wikimedia.walk({ ...keys, shipped: true });
    const [first, second, third] = steps;
    expect(first.line).toBe(
      'T216140 shipped in this replay: its sore spot healed. See what ranks first now.',
    );
    expect(second.line).not.toContain('Answer “Waiting”');
    expect(third.title).toBe('See what shipping changed');
    expect(third.button).toBe('Open WMR-6');
    const all = steps.map((step) => step.line).join(' ');
    expect(all).not.toContain('is first on Follow-ups');
    expect(all).not.toMatch(/The sore spot heals\./);
  });

  it('does the same for Fernhill', () => {
    const [first, , third] = SAMPLE_WORLD_WORDS.fernhill.walk({ ...keys, shipped: true });
    expect(first.line).toContain('WMR-6 shipped');
    expect(third.title).toBe('See what shipping changed');
  });
});

describe('the ready-made checks', () => {
  const vcl = {
    workItem: { id: '1', key: 'WMR-27', title: 'vcl' },
    path: 'modules/varnish/wikimedia_vcl.pp',
    repository: 'r',
    note: 'A real change, in review on the replay day. It edits a file the varnish incident touched, and T216140 is still open.',
  };
  const instance = { ...vcl, path: 'modules/varnish/instance.pp', note: 'Same change.' };
  const trial = (path: string) => ({ path, repository: 'r', note: 'Trial.' });

  it('says T216140 is still open only while it is', () => {
    expect(exampleNote(vcl, false)).toBe(vcl.note);
    expect(exampleNote(vcl, true)).not.toContain('still open');
    expect(exampleNote(vcl, true)).toContain('T216140 shipped in this replay');
    expect(exampleNote({ ...vcl, shippedNote: 'Healed now.' }, true)).toBe('Healed now.');
    expect(exampleNote(instance, true)).toBe('Same change.');
  });

  it('gives every button one verb and its own short label, short enough never to be cut', () => {
    const labels = exampleButtons([
      vcl,
      instance,
      trial('gerrit/gerrit.config.erb'),
      trial('varnish/upload-frontend.inc.vcl.erb'),
    ]);
    expect(labels).toEqual(['Check wikimedia', 'Check instance', 'Check gerrit', 'Check upload']);
    for (const label of labels) expect(label.length).toBeLessThanOrEqual(16);
    // Two files that start alike keep the next part, so no two buttons read the same.
    expect(exampleButtons([trial('a/upload-frontend.vcl'), trial('b/upload-backend.vcl')])).toEqual(
      ['Check upload-frontend', 'Check upload-backend'],
    );
    expect(exampleButtons([vcl, trial('a/b.py')])).toEqual(['Check wikimedia', 'Check b']);
  });
});
