/**
 * Wikimedia, replayed: the follow-ups each report lists, and the changes it links, as Jira
 * records. Status and priority are as they stood on the replay day; what came later is
 * said in the description, with the public link.
 */
import { SAMPLE_LABEL as SAMPLE } from '../../keys';
import { longDate } from '../dates';
import type { SampleIssue } from '../types';
import { gerritLink, phabricatorLink, REPLAY_DAY } from './wikimediaPlaces';

const ON_THE_DAY = longDate(REPLAY_DAY);
/** The day the replay study read every task's status. */
const STUDY_DAY = longDate('2026-12-08');

interface TaskFacts {
  task: string;
  title: string;
  priority: string;
  createdOn: string;
  /** Closed by the replay day. */
  doneOn?: string;
  /** What happened to it after the replay day. */
  later: string;
}

const followUp = ({ task, title, priority, createdOn, doneOn, later }: TaskFacts): SampleIssue => ({
  ref: task.toLowerCase(),
  storyKey: task,
  title: `${task}: ${title}`,
  kind: 'work',
  labels: ['follow-up', SAMPLE],
  priority,
  status: doneOn ? 'done' : 'todo',
  createdOn,
  doneOn,
  description: [
    `Phabricator task ${task}, opened on ${longDate(createdOn)}, priority ${priority} on ${ON_THE_DAY}.`,
    doneOn ? `Closed as resolved on ${longDate(doneOn)}.` : `Open on ${ON_THE_DAY}. ${later}`,
    `Source: ${phabricatorLink(task)}`,
  ].join('\n'),
});

const stillOpen = `Still open on ${STUDY_DAY}, when the replay study read it.`;

export const WIKIMEDIA_FOLLOW_UPS: SampleIssue[] = [
  followUp({
    task: 'T216140',
    title: 'Investigating using CI to automate testing VCL changes against all cluster/dc combos',
    priority: 'Low',
    createdOn: '2019-02-14',
    later: `${stillOpen} A deployment recorded for it in this replay is a demo of what would happen when it ships. In Wikimedia’s own tracker, it has not shipped.`,
  }),
  followUp({
    task: 'T184086',
    title: 'Add prometheus exporter to Gerrit',
    priority: 'Medium',
    createdOn: '2018-01-03',
    later: stillOpen,
  }),
  followUp({
    task: 'T224884',
    title: 'Rate limit requests to cache_upload',
    priority: 'Medium',
    createdOn: '2019-06-03',
    doneOn: '2019-06-06',
    later: '',
  }),
  followUp({
    task: 'T224888',
    title: 'Network port utilization alerts should be paging',
    priority: 'Medium',
    createdOn: '2019-06-03',
    doneOn: '2020-02-05',
    later: '',
  }),
  followUp({
    task: 'T183146',
    title: 'Monitor resource usage on a per-cgroup basis',
    priority: 'High',
    createdOn: '2017-12-18',
    later: 'Closed as resolved on 19 February 2020.',
  }),
  followUp({
    task: 'T217924',
    title: 'Make canary wait time configurable',
    priority: 'Medium',
    createdOn: '2019-03-08',
    later: 'Closed as resolved on 14 July 2020.',
  }),
  followUp({
    task: 'T242411',
    title: 'varnish parent unable to send signals to child',
    priority: 'Medium',
    createdOn: '2020-01-10',
    doneOn: '2020-01-22',
    later: '',
  }),
  followUp({
    task: 'T242417',
    title: 'varnish-fe crashes due to "Error in munmap(): Cannot allocate memory"',
    priority: 'High',
    createdOn: '2020-01-10',
    doneOn: '2020-01-22',
    later: '',
  }),
  followUp({
    task: 'T242620',
    title: 'ats-tls is having issues when varnish-fe goes away',
    priority: 'High',
    createdOn: '2020-01-13',
    later: 'Closed as resolved on 28 July 2020.',
  }),
  followUp({
    task: 'T243009',
    title:
      'Add option in Scap to restart php-fpm for emergency deployments, and skip depooling/pooling servers',
    priority: 'High',
    createdOn: '2020-01-16',
    later: 'Closed as resolved on 26 January 2021.',
  }),
  followUp({
    task: 'T228497',
    title: 'Review sizing of maps cluster',
    priority: 'High',
    createdOn: '2019-07-19',
    later: 'It was filed after an earlier maps incident. Closed as declined on 10 November 2022.',
  }),
];

interface ChangeFacts {
  change: number;
  title: string;
  createdOn: string;
  mergedOn?: string;
  note?: string;
  marks?: string[];
}

/** A Gerrit change to operations/puppet, as a work item. */
export const gerritChange = ({ change, title, createdOn, mergedOn, note, marks }: ChangeFacts) => ({
  ref: `g${change}`,
  storyKey: `Gerrit ${change}`,
  title: `Gerrit ${change}: ${title}`,
  kind: 'work' as const,
  labels: [...(marks ?? []), SAMPLE],
  status: mergedOn ? ('done' as const) : ('in_progress' as const),
  createdOn,
  doneOn: mergedOn,
  description: [
    `A real change to operations/puppet, uploaded on ${longDate(createdOn)}.`,
    mergedOn ? `Merged on ${longDate(mergedOn)}.` : '',
    note ?? '',
    `Source: ${gerritLink(change)}`,
  ]
    .filter(Boolean)
    .join('\n'),
});
