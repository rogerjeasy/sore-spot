/**
 * Cards as Sore Spot really sends them: built with the server's own toBridgeReply, so the
 * comment's tests read the lines the bridge writes, and cannot drift from them.
 */
import { cardStoryLines } from '../../src/shared/agentText';
import { toBridgeReply } from '../../src/shared/bridge/reply';
import type { CardView, CheckResult } from '../../src/shared/views/card';

const followUp = {
  done: false,
  declined: false,
  runInto: 8,
  waiting: 0,
};

const OWNER = { accountId: 'acc-3', name: 'Ada Lovelace' };

export const WIKIMEDIA_VIEW: CardView = {
  soreSpotId: 's4',
  state: 'open',
  form: 'full',
  world: 'real',
  sameCause: false,
  places: [{ entryId: 'e', kind: 'file', place: 'modules/varnish/manifests/instance.pp' }],
  team: 'SRE',
  asked: 'answer',
  story: {
    incident: {
      id: 'i',
      key: 'WMR-4',
      title: 'Server errors in every data centre after a MediaWiki config change',
      occurredAt: '2020-01-08T10:00:00.000Z',
    },
    whatHappened: 'A MediaWiki config change made EventBus use TLS.',
    watchFor: 'A crashed Varnish child was not treated as critical until WMR-22.',
    accepted: { until: '2027-03-01', by: { accountId: 'acc-2', name: 'Grace Hopper' } },
    stillOpen: [
      {
        ...followUp,
        id: 'f1',
        key: 'WMR-14',
        title: 'T242620: ats-tls is having issues when varnish-fe goes away',
        ageDays: 30,
      },
      {
        ...followUp,
        id: 'f2',
        key: 'WMR-11',
        title: 'T217924: Make canary wait time configurable',
        ageDays: 341,
        runInto: 1,
        waiting: 1,
        owner: OWNER,
      },
      {
        ...followUp,
        id: 'f3',
        key: 'WMR-15',
        title: 'Add an option',
        ageDays: 27,
        runInto: 2,
        doneInJira: true,
      },
    ],
    done: [],
    also: [],
    servicesOnly: false,
  },
};

const RESTRICTED_VIEW: CardView = {
  ...WIKIMEDIA_VIEW,
  soreSpotId: 's9',
  form: 'restricted',
  team: 'Traffic',
  asked: 'nothing',
  story: undefined,
};

const result: CheckResult = {
  outcome: 'answer_needed',
  cards: [WIKIMEDIA_VIEW, RESTRICTED_VIEW],
  moreCount: 0,
  rehearsal: false,
  matchedByPathOnly: false,
  workItem: { id: 'w', key: 'FERN-22', title: 'Tidy' },
};

/** The two cards as the bridge sends them: no person named. */
export const [WIKIMEDIA_CARD, RESTRICTED_CARD] = toBridgeReply(result).cards as [
  ReturnType<typeof toBridgeReply>['cards'][number],
  ReturnType<typeof toBridgeReply>['cards'][number],
];

/** The same card as a Sore Spot from before names were left out would send it. */
export const NAMED_CARD = { ...WIKIMEDIA_CARD, lines: cardStoryLines(WIKIMEDIA_VIEW) };

/** The same two cards as a public repository's check sends them: every one withheld. */
const PUBLIC_RESULT: CheckResult = {
  ...result,
  cards: [{ ...WIKIMEDIA_VIEW, form: 'restricted', story: undefined, places: [] }, RESTRICTED_VIEW],
};
export const [PUBLIC_CARD] = toBridgeReply(PUBLIC_RESULT, { publicRepository: true }).cards as [
  ReturnType<typeof toBridgeReply>['cards'][number],
];
/** A public repository's check that names no work item. */
export const [PUBLIC_CARD_NO_ITEM] = toBridgeReply(
  { ...PUBLIC_RESULT, workItem: undefined },
  { publicRepository: true },
).cards as [ReturnType<typeof toBridgeReply>['cards'][number]];
