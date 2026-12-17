/**
 * The lozenge on the panel's collapsed header: one short status, so a sore spot is noticed
 * before anyone opens the panel. It leads with this work item's own state, as the open panel
 * does, then counts what other incidents left open on the same files. Nothing when nothing
 * applies.
 */
import { describe, expect, it } from 'vitest';
import type { PanelStatusFacts } from '../../src/shared/panelStatus';
import { panelStatus } from '../../src/shared/panelStatus';

const none: PanelStatusFacts = {
  waitingOn: [],
  others: { open: 0, answerNeeded: false, toConfirm: 0, answered: 0 },
};

const others = (extra: Partial<PanelStatusFacts['others']>): PanelStatusFacts['others'] => ({
  ...none.others,
  ...extra,
});

describe('the collapsed panel’s status', () => {
  it('says nothing when nothing applies', () => {
    expect(panelStatus(none)).toBeUndefined();
  });

  it('names what this work waits on, first of all', () => {
    expect(
      panelStatus({ ...none, waitingOn: ['WMR-6'], own: 'shipped', others: others({ open: 2 }) }),
    ).toEqual({ label: 'Waiting on WMR-6', tone: 'moved' });
    expect(panelStatus({ ...none, waitingOn: ['WMR-6', 'WMR-7', 'WMR-8'] })?.label).toBe(
      'Waiting on 3 follow-ups',
    );
  });

  it('leads with a follow-up’s own state, in the open panel’s words', () => {
    expect(panelStatus({ ...none, own: 'shipped' })).toEqual({ label: 'Shipped', tone: 'success' });
    expect(panelStatus({ ...none, own: 'doneNotDeployed' })).toEqual({
      label: 'Done, not deployed',
      tone: 'moved',
    });
    expect(panelStatus({ ...none, own: 'notDeployed' })).toEqual({
      label: 'Not deployed',
      tone: 'removed',
    });
  });

  it('never lets another incident’s open sore spot hide that this work shipped', () => {
    expect(
      panelStatus({ ...none, own: 'shipped', others: others({ open: 1, answered: 1 }) }),
    ).toEqual({
      label: 'Shipped · 1 other open',
      tone: 'success',
    });
    expect(panelStatus({ ...none, own: 'healed', others: others({ open: 3 }) })?.label).toBe(
      'Healed · 3 other open',
    );
    expect(
      panelStatus({ ...none, own: 'shipped', others: others({ open: 1, answerNeeded: true }) })
        ?.label,
    ).toBe('Shipped · answer needed');
  });

  it('leads with an incident’s own sore spot', () => {
    expect(panelStatus({ ...none, own: 'soreSpot' })).toEqual({
      label: 'Sore spot',
      tone: 'removed',
    });
    expect(panelStatus({ ...none, own: 'toReview' })).toEqual({
      label: 'To review',
      tone: 'default',
    });
    expect(panelStatus({ ...none, own: 'healed' })).toEqual({ label: 'Healed', tone: 'success' });
  });

  it('on work that only touched sore spots: asks, then waits for a person, then says answered', () => {
    expect(panelStatus({ ...none, others: others({ open: 3, answerNeeded: true }) })).toEqual({
      label: 'Answer needed',
      tone: 'removed',
    });
    expect(panelStatus({ ...none, others: others({ open: 1, toConfirm: 1 }) })).toEqual({
      label: 'To confirm',
      tone: 'moved',
    });
    expect(panelStatus({ ...none, others: others({ open: 1, answered: 1 }) })).toEqual({
      label: 'Answered · 1 open',
      tone: 'success',
    });
  });

  it('counts touched sore spots that ask for nothing', () => {
    expect(panelStatus({ ...none, others: others({ open: 1 }) })).toEqual({
      label: 'Sore spot',
      tone: 'removed',
    });
    expect(panelStatus({ ...none, others: others({ open: 2 }) })?.label).toBe('2 sore spots');
  });

  it('never runs past four words', () => {
    const all: PanelStatusFacts[] = [
      { ...none, waitingOn: ['WMR-6', 'WMR-7', 'WMR-8'] },
      { ...none, own: 'shipped', others: others({ open: 12 }) },
      { ...none, own: 'healed', others: others({ open: 2, answerNeeded: true }) },
      { ...none, own: 'doneNotDeployed', others: others({ open: 4, answerNeeded: true }) },
      { ...none, own: 'notDeployed', others: others({ open: 4 }) },
      { ...none, others: others({ open: 12, answered: 12 }) },
    ];
    for (const facts of all) {
      const words = panelStatus(facts)
        ?.label.split(' ')
        .filter((word) => word !== '·');
      expect(words?.length).toBeLessThanOrEqual(4);
    }
  });
});
