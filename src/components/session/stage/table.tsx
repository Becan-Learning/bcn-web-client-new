"use client";

import { motion } from "motion/react";
import { useRef, useState, type ReactNode } from "react";
import { holdsEmphasis, pulseKey, textEntrance, type MotionPlan } from "@/lib/stage/animation";
import { samePart } from "@/lib/stage/op";
import type { TablePart, TableProps, TableState } from "@/lib/stage/ops/table";
import type { TableElement } from "@/lib/stage/scene-state";
import { isTableNumber } from "@/lib/stage/table-number";
import { usePulse, useStageMotion, useStageScene } from "./motion-context";
import { RichText } from "./rich-text";
import { TableCellValue } from "./table-cell-value";

type Column = TableProps["columns"][number];
type HeaderGroup = { group?: string; start: number; span: number };

const headerCell = "min-w-14 border border-line bg-panel px-2 py-1.5 font-semibold";
const dataCell = "border border-line px-2 py-1.5 whitespace-pre-line [overflow-wrap:anywhere]";
const aligns = { start: "text-start", center: "text-center", end: "text-end" };
const writeTime = 0.2;
const cellStagger = 0.045;
const mark = "bg-panel outline outline-2 -outline-offset-2 outline-warmth";

function headerGroups(columns: Column[]): HeaderGroup[] {
  const groups: HeaderGroup[] = [];
  columns.forEach(({ group }, start) => {
    const previous = groups.at(-1);
    if (group !== undefined && previous?.group === group) previous.span++;
    else groups.push({ group, start, span: 1 });
  });
  return groups;
}

type Write = { plan: MotionPlan | null; delay: number };

function Written({ write, children }: { write: Write; children: ReactNode }) {
  if (!write.plan) return children;
  return (
    <motion.div
      initial={write.plan.initial}
      animate={write.plan.animate}
      transition={{ ...write.plan.transition, duration: writeTime, delay: write.delay }}
    >
      {children}
    </motion.div>
  );
}

export function StageTable({ element }: { element: TableElement }) {
  const { id, enter, props: { columns, rows }, initialRowCount = rows.length, lastEditedCell } = element;
  const settings = useStageMotion();
  const { restored } = useStageScene();
  const [mountedRowCount] = useState(rows.length);
  const wasRestored = restored.has(id);
  const plan = settings.reduced ? null : textEntrance("write", settings);
  const headerPlan = enter === "write" && !wasRestored ? plan : null;
  const grouped = columns.some(({ group }) => group !== undefined);
  const groups = headerGroups(columns);
  const top = { plan: headerPlan, delay: 0 };
  const second = { plan: headerPlan, delay: writeTime };

  return (
    <div tabIndex={0}
      className="max-w-full overflow-x-auto rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
      <table className="w-full border-collapse text-sm leading-base text-ink">
        {grouped ? groups.map(({ start, span }) => <colgroup key={start} span={span} />) : null}
        <thead className="text-ink-2">
          {grouped ? (
            <>
              <tr>
                {groups.map(({ group, start, span }) => group === undefined ? (
                  <ColumnHeader key={start} column={columns[start]!} rowSpan={2} write={top} />
                ) : (
                  <th key={start} scope="colgroup" colSpan={span} className={`${headerCell} text-center`}>
                    <Written write={top}><RichText text={group} /></Written>
                  </th>
                ))}
              </tr>
              <tr>
                {columns.map((column, col) => column.group === undefined ? null : (
                  <ColumnHeader key={col} column={column} write={second} />
                ))}
              </tr>
            </>
          ) : (
            <tr>{columns.map((column, col) => <ColumnHeader key={col} column={column} write={top} />)}</tr>
          )}
        </thead>
        <tbody>
          {rows.map((cells, row) => {
            const appended = row >= initialRowCount;
            const alreadyShown = wasRestored && row < mountedRowCount;
            const initialWrite = !alreadyShown && row < mountedRowCount && headerPlan;
            const delay = initialWrite ? (row + (grouped ? 2 : 1)) * writeTime : 0;
            const rowPlan = appended && !alreadyShown ? plan : headerPlan;
            return (
              <DataRow
                key={row}
                id={id}
                row={row}
                cells={cells}
                columns={columns}
                reduced={settings.reduced}
                write={{ plan: rowPlan, delay }}
                stagger={appended ? cellStagger : 0}
                edit={alreadyShown ? undefined : lastEditedCell}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ColumnHeader({ column, rowSpan, write }: { column: Column; rowSpan?: number; write: Write }) {
  return (
    <th scope="col" rowSpan={rowSpan} className={`${headerCell} ${aligns[column.align ?? "start"]}`}>
      <Written write={write}><RichText text={column.label} /></Written>
    </th>
  );
}

function usePartEmphasis<E extends HTMLElement>(id: string, part: TablePart, reduced: boolean) {
  const { cue, highlightedParts } = useStageScene();
  const ref = useRef<E>(null);
  const highlighted = highlightedParts.some((item) => item.target === id && samePart(item.part, part));
  usePulse(ref, cue?.animation === "indicate" || highlighted ? pulseKey(cue, id, reduced, part) : null);
  return { ref, emphasised: highlighted || holdsEmphasis(cue, id, reduced, part) };
}

function DataRow({
  id, row, cells, columns, write, stagger, reduced, edit,
}: {
  id: string;
  row: number;
  cells: string[];
  columns: Column[];
  write: Write;
  stagger: number;
  reduced: boolean;
  edit?: TableState["lastEditedCell"];
}) {
  const { ref, emphasised } = usePartEmphasis<HTMLTableRowElement>(id, { row }, reduced);
  return (
    <tr ref={ref} data-emphasis={emphasised ? "" : undefined} className={emphasised ? mark : undefined}>
      {cells.map((value, col) => (
        <DataCell
          key={col}
          id={id}
          part={{ row, col }}
          column={columns[col]!}
          value={value}
          write={{ plan: write.plan, delay: write.delay + col * stagger }}
          reduced={reduced}
          previous={edit?.row === row && edit.col === col ? edit.previous : undefined}
        />
      ))}
    </tr>
  );
}

function DataCell({ id, part, column, value, write, reduced, previous }: {
  id: string;
  part: TablePart;
  column: Column;
  value: string;
  write: Write;
  reduced: boolean;
  previous?: string;
}) {
  const { ref, emphasised } = usePartEmphasis<HTMLTableCellElement>(id, part, reduced);
  const numeric = isTableNumber(value);
  const align = column.align ?? (numeric ? "end" : "start");
  return (
    <td ref={ref} data-emphasis={emphasised ? "" : undefined}
      className={`${dataCell} ${aligns[align]} ${numeric ? "tabular-nums" : ""} ${emphasised ? mark : ""}`}>
      <Written write={write}><TableCellValue value={value} reduced={reduced} previous={previous} /></Written>
    </td>
  );
}
