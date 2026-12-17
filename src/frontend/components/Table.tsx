import React from 'react';
import type { ReactNode } from 'react';
import { DynamicTable, Text } from '@forge/react';
import { toNative } from './toNative';

export interface TableRow {
  key: string;
  cells: ReactNode[];
}

interface Props {
  columns: readonly string[];
  rows: readonly TableRow[];
  /** What the table says when it has no rows: the sentence that says what would fill it. */
  empty: string;
  /** Each column's share of the width, in percent, where a column needs more or less room. */
  widths?: readonly (number | undefined)[];
  /** Names the table for everyone, a screen reader included, above its head row. */
  caption?: string;
}

const toCells = (row: TableRow) =>
  row.cells.map((content, index) => ({ key: `${row.key}-${index}`, content: toNative(content) }));

/** Jira's own table, with one calm sentence when there is nothing to list. */
export const Table = ({ columns, rows, empty, widths, caption }: Props) => (
  <DynamicTable
    caption={caption}
    head={{
      cells: columns.map((title, index) => ({
        key: title,
        content: title,
        width: widths?.[index],
      })),
    }}
    rows={rows.map((row) => ({ key: row.key, cells: toCells(row) }))}
    emptyView={<Text color="color.text.subtle">{empty}</Text>}
  />
);
