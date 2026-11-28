/* VENDORED COPY. Do not edit here.
   Source: Becan-Learning/bcn-lk-agent-new, scene-engine/src/ops/table.ts
   Commit: fdc8a9b89d331bf65d61738eb2fe33c0ca0bf4c8 (base of the contract v5 working tree)
   CONTRACT_VERSION: 5 (docs/contract.md in the agent repo)
   Re-vendor by copying op.ts, scene-state.ts and ops/*.ts as they are, dropping the ".js" suffix on
   their relative imports, together with scene-engine/fixtures/*.jsonl, and update this header. */
/** Table props, changes and animation parts shared by the Scene Engine and the Stage. */
import { z } from "zod";
import { richTextProblem } from "./text";

export const MAX_TABLE_COLUMNS = 12;
export const MAX_TABLE_ROWS = 30;

const markup = { message: "unclosed or empty $...$ (write \\$ for a literal dollar sign)" };
const label = z.string().min(1).max(40).refine((value) => richTextProblem(value) === null, markup);
const cell = z.string().max(80).refine((value) => richTextProblem(value) === null, markup);
const row = z.array(cell).min(1).max(MAX_TABLE_COLUMNS);

const ColumnSchema = z.object({
  label,
  group: label.optional(),
  align: z.enum(["start", "end", "center"]).optional(),
}).strict();

export const TablePropsSchema = z.object({
  columns: z.array(ColumnSchema).min(1).max(MAX_TABLE_COLUMNS),
  rows: z.array(row).max(MAX_TABLE_ROWS),
}).strict().refine((table) => table.rows.every((cells) => cells.length === table.columns.length), {
  path: ["rows"],
  message: "each row must have as many cells as the table has columns",
});
export type TableProps = z.infer<typeof TablePropsSchema>;

const rowIndex = z.number().int().min(0);
const colIndex = z.number().int().min(0);

export const AddRowChangeSchema = z.object({ addRow: row }).strict();
export const SetCellChangeSchema = z.object({
  setCell: z.object({ row: rowIndex, col: colIndex, value: cell }).strict(),
}).strict();

export const TableRowPartSchema = z.object({ row: rowIndex }).strict();
export const TableCellPartSchema = z.object({ row: rowIndex, col: colIndex }).strict();

type TableChange = z.infer<typeof AddRowChangeSchema> | z.infer<typeof SetCellChangeSchema>;
export type TableCellPart = z.infer<typeof TableCellPartSchema>;
export type TablePart = z.infer<typeof TableRowPartSchema> | TableCellPart;

export function checkTablePart(table: TableProps, part: TablePart): string | null {
  if (part.row >= table.rows.length) return `table row ${part.row} is out of range`;
  if ("col" in part && part.col >= table.columns.length) return `table column ${part.col} is out of range`;
  return null;
}

export function checkTableChange(table: TableProps, change: TableChange): string | null {
  if ("setCell" in change) return checkTablePart(table, change.setCell);
  if (table.rows.length >= MAX_TABLE_ROWS) return `a table can have at most ${MAX_TABLE_ROWS} rows`;
  if (change.addRow.length !== table.columns.length)
    return `the table has ${table.columns.length} columns; the new row must have that many cells`;
  return null;
}

/** Table details kept by the fold so a batched render can still animate its updates. */
export interface TableState {
  props: TableProps;
  initialRowCount?: number;
  lastEditedCell?: TableCellPart & { previous: string };
}

/** Apply a validated change, preserving the identity of untouched rows and columns. */
export function updateTable<T extends TableState>(table: T, change: TableChange): T {
  const { rows } = table.props;
  if ("addRow" in change) return {
    ...table,
    props: { ...table.props, rows: [...rows, change.addRow] },
    initialRowCount: table.initialRowCount ?? rows.length,
  };
  const { row, col, value } = change.setCell;
  return {
    ...table,
    props: {
      ...table.props,
      rows: rows.map((cells, r) =>
        r === row ? cells.map((cell, c) => c === col ? value : cell) : cells,
      ),
    },
    lastEditedCell: { row, col, previous: rows[row]![col]! },
  };
}

export function sameTablePart(a: TablePart, b: TablePart): boolean {
  return a.row === b.row && ("col" in a ? a.col : undefined) === ("col" in b ? b.col : undefined);
}
