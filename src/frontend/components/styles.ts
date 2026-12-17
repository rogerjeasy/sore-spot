/** The few shapes Sore Spot draws itself. Everything else is Atlassian's own component. */
import { xcss } from '@forge/react';

export const surface = xcss({
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'border.radius.200',
  padding: 'space.200',
  backgroundColor: 'elevation.surface',
});

/** A page's card: the same surface, always as wide as the page. */
export const section = xcss({
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'border.radius.200',
  padding: 'space.200',
  backgroundColor: 'elevation.surface',
  width: '100%',
});

export const sunken = xcss({
  borderRadius: 'border.radius.200',
  padding: 'space.200',
  backgroundColor: 'color.background.neutral',
});

export const labelColumn = xcss({ width: '108px', minWidth: '108px' });
export const grow = xcss({ flexGrow: '1', minWidth: '0px' });
/** Two to a row on a wide page, with room for the space between them. */
export const half = xcss({ width: '46%', minWidth: '320px', flexGrow: '1' });
export const pagePadding = xcss({ padding: 'space.300', maxWidth: '1180px' });
export const tile = xcss({
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'border.radius.200',
  padding: 'space.200',
  // Three to a row on a wide page, one to a row on a narrow one.
  width: '30%',
  minWidth: '220px',
  flexGrow: '1',
  textAlign: 'left',
  backgroundColor: 'elevation.surface.raised',
});
export const compactTile = xcss({
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'border.radius.200',
  paddingBlock: 'space.100',
  paddingInline: 'space.150',
  width: '30%',
  minWidth: '180px',
  flexGrow: '1',
  textAlign: 'left',
  backgroundColor: 'elevation.surface.raised',
});
export const numberColumn = xcss({ width: '20px', minWidth: '20px' });
export const receiptLabel = xcss({ width: '208px', minWidth: '208px' });
/** A column of text, three to a row on a wide page, without a border of its own. */
export const textColumn = xcss({ width: '30%', minWidth: '180px', flexGrow: '1' });
/** A column of buttons, so the words beside them start on one line down a list. */
export const actionColumn = xcss({ minWidth: '152px' });
/** A row of a list that reads top to bottom, with a hairline above each row after the first. */
export const listRow = xcss({
  paddingBlock: 'space.150',
  borderTopColor: 'color.border',
  borderTopWidth: 'border.width',
  borderTopStyle: 'solid',
});
/** The first row of such a list: no hairline above it. */
export const firstListRow = xcss({ paddingBlock: 'space.150' });
/** A compact card of three to a row: an icon, a word and one line. */
export const pillar = xcss({
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'border.radius.200',
  padding: 'space.150',
  width: '30%',
  minWidth: '200px',
  flexGrow: '1',
  backgroundColor: 'elevation.surface.raised',
});
/** A folded section's header, pressed to open or close it. */
export const foldHeader = xcss({
  width: '100%',
  padding: 'space.0',
  backgroundColor: 'color.background.neutral.subtle',
  textAlign: 'left',
});
/** Room for a step's mark, so the titles beside it start on one line. */
export const stepMark = xcss({ width: '72px', minWidth: '72px' });
/** A role's choice beside its work item on the review, so each linked item takes one line. */
export const roleChoice = xcss({ width: '240px', minWidth: '240px', maxWidth: '240px' });
