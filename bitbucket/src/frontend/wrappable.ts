/**
 * A pull request's side panel is narrow, and a file path has no spaces to wrap at. An
 * invisible break after each slash and underscore lets it wrap without changing what it says.
 */
export const wrappable = (text: string): string => text.replace(/([/_])/g, '$1​');
