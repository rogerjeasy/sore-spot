/**
 * A change is a piece of work that may touch code. It is identified by its work item
 * when it has one (architecture, section 6.2).
 */
export const changeKeyOf = (workItemId: string): string => `wi:${workItemId}`;
