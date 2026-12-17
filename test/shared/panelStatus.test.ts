/**
 * The lozenge on the panel's collapsed header: one short status, so a sore spot is noticed
 * before anyone opens the panel. Nothing when nothing applies.
 */
import { describe, expect, it } from 'vitest';
import type { PanelStatusFacts } from '../../src/shared/panelStatus';
import { panelStatus } from '../../src/shared/panelStatus';

const none: PanelStatusFacts = {
  waitingOn: [],
  answerNeeded: false,
  doneNotDeployed: false,
  open: 0,
  toReview: 0,
  healed: false,
};

describe('the collapsed panel’s status', () => {
  it('says nothing when nothing applies', () => {
    expect(panelStatus(none)).toBeUndefined();
  });

  it('counts open sore spots', () => {
    expect(panelStatus({ ...none, open: 2 })).toEqual({
      label: '2 open sore spots',
      tone: 'removed',
    });
    expect(panelStatus({ ...none, open: 1 })?.label).toBe('1 open sore spot');
  });

  it('names what this work waits on, first of all', () => {
    expect(panelStatus({ ...none, waitingOn: ['WMR-6'], answerNeeded: true, open: 2 })).toEqual({
      label: 'Waiting on WMR-6',
      tone: 'moved',
    });
    expect(panelStatus({ ...none, waitingOn: ['WMR-6', 'WMR-7', 'WMR-8'] })?.label).toBe(
      'Waiting on WMR-6 and 2 more',
    );
  });

  it('asks for an answer before it counts', () => {
    expect(panelStatus({ ...none, answerNeeded: true, open: 3 })).toEqual({
      label: 'Answer needed',
      tone: 'removed',
    });
  });

  it('says a follow-up done in Jira is not deployed yet', () => {
    expect(panelStatus({ ...none, doneNotDeployed: true, open: 1 })).toEqual({
      label: 'Done, not deployed',
      tone: 'moved',
    });
  });

  it('keeps the quieter states: to review, then healed', () => {
    expect(panelStatus({ ...none, toReview: 1 })).toEqual({ label: 'To review', tone: 'default' });
    expect(panelStatus({ ...none, healed: true })).toEqual({ label: 'Healed', tone: 'success' });
    expect(panelStatus({ ...none, healed: true, open: 1 })?.label).toBe('1 open sore spot');
  });
});
