/**
 * Why a change in Jira did not happen, in plain words. Jira's own error arrives as
 * "Jira POST failed with 403: {json}"; a screen never shows the JSON.
 */

/** Jira answers this when the site has outgoing email switched off. */
const EMAIL_OFF_TEXT = /outgoing e-?mails? (?:is |are )?disabled/i;

export const EMAIL_OFF = {
  short: 'This site has outgoing email off.',
  title: 'Weekly digest not sent',
  /** Said once on "Needs a look", instead of a row for every email. */
  line: 'This site has outgoing email off, so Jira refused the digest. Sore Spot stopped trying and asks again once a week. A Jira admin can turn outgoing email on, or switch the digest off under Settings.',
} as const;

export const isEmailOff = (raw: string | undefined): boolean =>
  Boolean(raw && EMAIL_OFF_TEXT.test(raw));

const STATUS = /^Jira \w+ failed with (\d{3}): ?([\s\S]*)$/;

/** What Jira said, as text: its error messages and field errors, never the JSON around them. */
function jiraSaid(detail: string): string {
  try {
    const body = JSON.parse(detail) as { errorMessages?: unknown; errors?: unknown };
    const messages = Array.isArray(body.errorMessages)
      ? body.errorMessages.filter((m): m is string => typeof m === 'string')
      : [];
    const errors =
      body.errors && typeof body.errors === 'object'
        ? Object.entries(body.errors as Record<string, unknown>)
            .filter(([, value]) => typeof value === 'string')
            .map(([field, value]) => `${field}: ${String(value)}`)
        : [];
    const said = [...messages, ...errors].join(' ').trim();
    return said ? ` Jira said: “${said.slice(0, 160)}”` : '';
  } catch {
    return '';
  }
}

/** One plain line for a failed change in Jira. Empty when there is no error to say. */
export function plainJiraError(raw: string | undefined): string {
  if (!raw) return '';
  if (isEmailOff(raw)) return EMAIL_OFF.short;
  const found = STATUS.exec(raw);
  if (!found) return 'Sore Spot could not reach Jira.';
  const status = Number(found[1]);
  const said = jiraSaid(found[2] ?? '');
  if (status === 401 || status === 403)
    return `Jira refused: Sore Spot may not do this on this work item.${said}`;
  if (status === 404) return 'The work item is gone, or Sore Spot cannot see it.';
  if (status === 429) return 'Jira was busy and asked Sore Spot to wait.';
  if (status >= 500) return 'Jira did not answer.';
  return `Jira refused the change.${said}`;
}

/** The real number of tries, and whether Sore Spot stopped: never a count the copy disagrees with. */
export function triesLine(attempts: number, stopped: boolean): string {
  const tried = attempts === 1 ? 'Tried once' : `Tried ${attempts} times`;
  return stopped ? `${tried}, then stopped` : tried;
}
