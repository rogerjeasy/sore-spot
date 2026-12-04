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
}

const toCells = (row: TableRow) =>
  row.cells.map((content, index) => ({ key: `${row.key}-${index}`, content: toNative(content) }));

/** Jira's own table, with one calm sentence when there is nothing to list. */
export const Table = ({ columns, rows, empty }: Props) => (
  <DynamicTable
    head={{ cells: columns.map((title) => ({ key: title, content: title })) }}
    rows={rows.map((row) => ({ key: row.key, cells: toCells(row) }))}
    emptyView={<Text color="color.text.subtle">{empty}</Text>}
  />
);
