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

export const sunken = xcss({
  borderRadius: 'border.radius.200',
  padding: 'space.200',
  backgroundColor: 'color.background.neutral',
});

export const labelColumn = xcss({ width: '108px', minWidth: '108px' });
export const narrowLabelColumn = xcss({ width: '84px', minWidth: '84px' });
export const grow = xcss({ flexGrow: '1', minWidth: '0px' });
export const half = xcss({ width: '50%', minWidth: '320px', flexGrow: '1' });
export const pagePadding = xcss({ padding: 'space.300', maxWidth: '1180px' });
export const tile = xcss({
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'border.radius.200',
  padding: 'space.200',
  minWidth: '220px',
  flexGrow: '1',
  backgroundColor: 'elevation.surface.raised',
});
