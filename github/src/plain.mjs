// @ts-check
/** Text from Jira, shown as text in GitHub's markdown. */

/** Zero width: breaks a link or a mention without changing what a person reads. */
export const ZERO_WIDTH = '\u200b';

/**
 * Text from Jira, shown as text: no markup, no links, no images, and no one is notified by an
 * "@". GitHub turns a bare "https://..." or "www...." into a link, so both are broken too.
 * @param {string} text
 */
export const plain = (text) =>
  String(text)
    .replace(/[\\`*_[\]<>|~#&()!]/g, (character) => `\\${character}`)
    .replace(/@/g, `@${ZERO_WIDTH}`)
    .replace(/:\/\//g, `://${ZERO_WIDTH}`)
    .replace(/www\./gi, (www) => `${www.slice(0, 3)}${ZERO_WIDTH}.`)
    .replace(/\s*\n\s*/g, ' ');
