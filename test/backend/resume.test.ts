/** A sample load that failed keeps what it made; loading again makes only what is missing. */
import { describe, expect, it } from 'vitest';
import {
  isResumed,
  LINKS_DONE,
  madeIssues,
  missingIssues,
  missingServices,
  progressOf,
  SAMPLE_BATCH,
  stillToMove,
} from '../../src/backend/sample/resume';
import type { SampleIssue } from '../../src/backend/sample/types';
import type { CreatedRecordRow } from '../../src/backend/store/rows';

const row = (fields: Partial<CreatedRecordRow>): CreatedRecordRow => ({
  id: 'r',
  origin: 'sample',
  batchId: SAMPLE_BATCH,
  kind: 'issue',
  recordId: '1',
  createdAt: '2026-12-08T10:00:00.000Z',
  ...fields,
});

const issue = (ref: string, status: SampleIssue['status'] = 'todo'): SampleIssue => ({
  ref,
  storyKey: ref.toUpperCase(),
  title: ref,
  kind: 'work',
  status,
  createdOn: '2026-11-01',
});

describe('progressOf: where a sample load stopped', () => {
  it('finds nothing on a first load', () => {
    const progress = progressOf([], 'Fernhill Tickets (sample)');
    expect(isResumed(progress)).toBe(false);
    expect(progress.issues.size).toBe(0);
    expect(progress.linked).toBe(false);
  });

  it('reads the project, components, work items and links already made', () => {
    const progress = progressOf(
      [
        row({ kind: 'project', recordId: '100', recordKey: 'FERN2', title: 'Fernhill FERN2' }),
        row({ kind: 'component', recordId: 'Payments', recordKey: 'Payments' }),
        row({ kind: 'issue', recordId: '501', recordKey: 'FERN2-1', title: 'pay311' }),
        row({ kind: 'link', recordId: LINKS_DONE }),
      ],
      'Fernhill Tickets (sample)',
    );
    expect(progress.project).toEqual({ id: '100', key: 'FERN2', name: 'Fernhill FERN2' });
    expect([...progress.components]).toEqual(['Payments']);
    expect(progress.issues.get('pay311')).toEqual({ id: '501', key: 'FERN2-1' });
    expect(progress.linked).toBe(true);
    expect(isResumed(progress)).toBe(true);
  });

  it('names a project written down without a title after the world', () => {
    const progress = progressOf(
      [row({ kind: 'project', recordId: '100', recordKey: 'FERN' })],
      'Fernhill Tickets (sample)',
    );
    expect(progress.project?.name).toBe('Fernhill Tickets (sample)');
  });

  it('ignores rows of another batch', () => {
    const progress = progressOf(
      [row({ kind: 'project', batchId: 'other', recordId: '9', recordKey: 'X' })],
      'Fernhill',
    );
    expect(isResumed(progress)).toBe(false);
  });
});

describe('a resumed load makes only what is missing', () => {
  const progress = progressOf(
    [
      row({ kind: 'project', recordId: '100', recordKey: 'FERN' }),
      row({ kind: 'component', recordId: 'Payments', recordKey: 'Payments' }),
      row({ kind: 'issue', recordId: '501', recordKey: 'FERN-1', title: 'a' }),
    ],
    'Fernhill',
  );

  it('skips the components already made', () => {
    expect(missingServices(['Payments', 'Search'], progress)).toEqual(['Search']);
  });

  it('skips the work items already made', () => {
    expect(missingIssues([issue('a'), issue('b')], progress).map((each) => each.ref)).toEqual([
      'b',
    ]);
  });

  it('writes down each new work item under the story name it was asked for', () => {
    const made = madeIssues(
      [issue('b'), issue('c')],
      [
        { id: '502', key: 'FERN-2' },
        { id: '503', key: 'FERN-3' },
      ],
    );
    expect(made).toEqual([
      { kind: 'issue', recordId: '502', recordKey: 'FERN-2', title: 'b' },
      { kind: 'issue', recordId: '503', recordKey: 'FERN-3', title: 'c' },
    ]);
  });
});

describe('stillToMove: no work item is moved twice', () => {
  const records = [
    { id: '1', issue: { status: 'done' as const } },
    { id: '2', issue: { status: 'in_progress' as const } },
    { id: '3', issue: { status: 'todo' as const } },
  ];

  it('moves every record that is not to do, on a first load', () => {
    expect(stillToMove(records, new Map()).map((record) => record.id)).toEqual(['1', '2']);
  });

  it('leaves alone a record already in the status the story gives it', () => {
    const current = new Map([
      ['1', 'done'],
      ['2', 'todo'],
    ]);
    expect(stillToMove(records, current).map((record) => record.id)).toEqual(['2']);
  });
});
