/**
 * How the bridge reads a field it was sent: trimmed, cut to size, and dropped when it is not
 * what it claims to be. Shared by every request kind.
 */
export class BridgeRequestError extends Error {}

export const MAX_TEXT = 500;
export const MAX_KEYS = 10;
const WORK_ITEM_KEY = /^[A-Z][A-Z0-9_]{0,9}-[1-9]\d*$/;

export const asText = (value: unknown, max = MAX_TEXT): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

export function required(value: string, what: string): string {
  if (!value) throw new BridgeRequestError(`The request names no ${what}.`);
  return value;
}

export const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** A whole number above zero, such as a pull request or a pipeline run. */
export const asCount = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;

/** Real Jira work item keys only, each once: "ops-1" is read as OPS-1. */
export const asKeys = (value: unknown): string[] => [
  ...new Set(
    (Array.isArray(value) ? value : [])
      .map((key) => asText(key, 64).toUpperCase())
      .filter((key) => WORK_ITEM_KEY.test(key)),
  ),
];

/** Only a web address is kept as a link: it is shown to people. */
export const asLink = (value: unknown): string | undefined => {
  const link = asText(value);
  return link.startsWith('https://') ? link : undefined;
};
