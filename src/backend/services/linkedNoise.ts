/**
 * Work linked to an incident that is not a follow-up: another incident, or an alert a
 * monitoring tool filed. On a real site these are linked as often as the promised fix, and
 * ranking them as unfinished promises would bury the ones that are.
 */
import type { EffectiveSettings } from '../../shared/settings';
import type { FollowUpPressure } from '../../shared/views/pressure';
import type { WorkItemRow } from '../store/rows';
import type { PressureBook } from './pressure';

/** Work types that are incidents or alerts themselves. A Problem is a follow-up, so it is not here. */
const INCIDENT_TYPE = /\b(incident|alert|alarm)\b/i;

/** Titles a monitoring or security tool writes: a tool tag, or an alert's own words. */
const ALERT_TITLE = [
  /^\s*(\[[^\]]*\]\s*)*(alert|alarm|firing)\b/i,
  /\[(sentinel|defender|crowdstrike|datadog|pagerduty|opsgenie|splunk|new ?relic|grafana|prometheus|cloudwatch|azure monitor|zabbix|nagios|sumo ?logic|elastic)\]/i,
  /\b(active threat|threat (confirmed|detected)|suspicious (powershell|login|sign-?in|activity|process)|malware|phishing)\b/i,
  /\bis (firing|triggered|down)\b/i,
];

export type NoiseCandidate = Pick<WorkItemRow, 'title' | 'issueType'>;

export function isLinkedNoise(item: NoiseCandidate, settings: EffectiveSettings): boolean {
  const type = item.issueType ?? '';
  if (type && settings.incidentTypes.some((name) => name.toLowerCase() === type.toLowerCase()))
    return true;
  if (INCIDENT_TYPE.test(type)) return true;
  return ALERT_TITLE.some((pattern) => pattern.test(item.title));
}

export interface SplitBook {
  /** Follow-ups, ranked again among themselves. */
  ranked: FollowUpPressure[];
  /** Linked work that is an incident or an alert, listed apart and never ranked. */
  linked: FollowUpPressure[];
}

/** Takes incidents and alerts out of the ranking, and numbers the rest again from 1. */
export function splitNoise(book: PressureBook, settings: EffectiveSettings): SplitBook {
  const noisy = new Set(
    book.followUps
      .filter((followUp) => isLinkedNoise(followUp.item, settings))
      .map((followUp) => followUp.item.id),
  );
  const kept = book.rows.filter((row) => !noisy.has(row.followUp.id));
  const ranked = kept.map((row, index) => ({ ...row, rank: index + 1, of: kept.length }));
  return { ranked, linked: book.rows.filter((row) => noisy.has(row.followUp.id)) };
}
