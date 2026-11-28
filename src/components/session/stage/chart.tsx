"use client";

import { AnimatePresence, motion } from "motion/react";
import { useId, useMemo, useState, type ReactNode } from "react";
import { holdsEmphasis, pulseKey, SECONDS } from "@/lib/stage/animation";
import { splitLatinRuns } from "@/lib/stage/bidi";
import { chartCount, chartLayout, chartNumber, type ChartLayout } from "@/lib/stage/chart-layout";
import { samePart } from "@/lib/stage/op";
import type { ChartPart, ChartProps } from "@/lib/stage/ops/chart";
import { westernDigits } from "@/lib/stage/rich-text";
import type { ChartElement } from "@/lib/stage/scene-state";
import { useStageMotion, useStageScene } from "./motion-context";
import { CountingNumber } from "./table-cell-value";

const seriesColors = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
const ink = "var(--bcn-ink)";
const secondaryInk = "var(--bcn-ink-2)";
const grid = "var(--bcn-line)";
const still = { duration: 0 };
const move = { duration: SECONDS.move, ease: "easeOut" } as const;
type Series = ChartProps["series"][number];
type Point = { x: number; y: number };

export function StageChart({ element }: { element: ChartElement }) {
  const { id, props, previousSeries, enter, meaning } = element;
  const { categories, series, refs, yLabel, type } = props;
  const { reduced, rtl } = useStageMotion();
  const restored = useStageScene().restored.has(id);
  const [mountedSeries] = useState(series);
  const draw = !reduced && !restored && enter === "create";
  const layout = chartLayout(props, rtl);
  const previousLayout = previousSeries && !reduced && (!restored || series !== mountedSeries)
    ? chartLayout({ ...props, series: previousSeries }, rtl) : undefined;
  const { width, height, axisStart, axisEnd, top, bottom, x, y, ticks, categoryWidth } = layout;
  const axisAnchor = rtl ? "start" : "end";
  const xMin = Math.min(axisStart, axisEnd);
  const xMax = Math.max(axisStart, axisEnd);
  const desc = useId();

  const marks = series.map((item, index) => (
    <ChartSeries key={index} {...{ id, index, item, type, layout, reduced, draw, previousLayout }}
      previous={previousLayout ? previousSeries?.[index] : undefined} />
  ));

  return (
    <div className="space-y-1 text-sm text-ink">
      {yLabel ? <p className="text-ink-2"><ChartLabel text={yLabel} /></p> : null}
      <div tabIndex={0}
        className="max-w-full overflow-x-auto rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
        <svg role="img" aria-label={westernDigits(meaning)} aria-describedby={desc}
          viewBox={`0 0 ${width} ${height}`} className="block max-h-96 w-full" style={{ minInlineSize: width }}>
          <desc id={desc}>{categories.map((category, index) =>
            `${westernDigits(category)}: ${series.map(({ name, values }) =>
              `${westernDigits(name)} ${chartNumber(values[index]!)}`).join("، ")}`).join(". ")}</desc>
          <g fill={secondaryInk} fontSize={12}>
            {ticks.map((tick) => (
              <g key={tick.value}>
                <line x1={xMin} x2={xMax} y1={tick.y} y2={tick.y} stroke={grid} />
                <text x={axisStart + (rtl ? 7 : -7)} y={tick.y} dy="0.34em"
                  textAnchor={axisAnchor} direction="ltr" className="tabular-nums">{chartNumber(tick.value)}</text>
              </g>
            ))}
            <line x1={xMin} x2={xMax} y1={y(0)} y2={y(0)} stroke={secondaryInk} />
            {categories.map((category, index) => (
              <foreignObject key={index} x={x(index) - categoryWidth / 2} y={layout.categoryBaseline}
                width={categoryWidth} height={layout.categoryLabelHeight}>
                <div className="px-1 text-center text-xs leading-base text-ink-2 [overflow-wrap:anywhere]">
                  <ChartLabel text={category} />
                </div>
              </foreignObject>
            ))}
          </g>
          {categories.map((_, category) => (
            <PartEmphasis key={category} id={id} part={{ category }} reduced={reduced}>
              <rect x={x(category) - categoryWidth / 2 + 2} y={top} rx={4}
                width={categoryWidth - 4} height={bottom - top} fill={secondaryInk} fillOpacity={0.12} />
            </PartEmphasis>
          ))}
          {reduced ? marks : <AnimatePresence>{marks}</AnimatePresence>}
          {refs?.map(({ value, label }, index) => (
            <g key={index} pointerEvents="none">
              <line x1={xMin} x2={xMax} y1={y(value)} y2={y(value)} stroke={secondaryInk} strokeDasharray="5 4" />
              <foreignObject x={xMin + 4} y={y(value) - 23} width={xMax - xMin - 8} height={22}>
                <div className="flex justify-end text-xs leading-base text-ink-2">
                  <span className="rounded-sm bg-ground px-1"><ChartLabel text={label} /></span>
                </div>
              </foreignObject>
            </g>
          ))}
        </svg>
      </div>
      {series.length > 1 ? (
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-ink-2">
          {series.map(({ name }, index) => (
            <li key={index} className="flex items-center gap-2">
              <svg aria-hidden="true" width={14} height={14} viewBox="0 0 14 14">
                {type === "bar"
                  ? <rect x={1} y={1} width={12} height={12} rx={2} fill={seriesColors[index]} />
                  : <path d={markerShapes[index]} transform="translate(7 7)" fill={seriesColors[index]} />}
              </svg>
              <ChartLabel text={name} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ChartLabel({ text }: { text: string }) {
  return (
    <bdi>
      {splitLatinRuns(westernDigits(text)).map(({ text, ltr }, index) =>
        ltr ? <span key={index} dir="ltr" className="[unicode-bidi:isolate]">{text}</span> : text,
      )}
    </bdi>
  );
}

// The line's markers repeat the legend's shapes, so comparing series does not depend on hue.
const markerShapes = [
  "M -5 0 a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0",
  "M -4 -4 H 4 V 4 H -4 Z",
  "M 0 -6 L 6 0 L 0 6 L -6 0 Z",
  "M 0 -6 L 5 4 H -5 Z",
  "M -5 -2 H -2 V -5 H 2 V -2 H 5 V 2 H 2 V 5 H -2 V 2 H -5 Z",
];

function ChartSeries({ id, index, item, type, layout, reduced, draw, previousLayout, previous }: {
  id: string;
  index: number;
  item: Series;
  type: ChartProps["type"];
  layout: ChartLayout;
  reduced: boolean;
  draw: boolean;
  previousLayout?: ChartLayout;
  previous?: Series;
}) {
  const color = seriesColors[index]!;
  const bar = type === "bar";
  const points = (data: Series, layout: ChartLayout) => data.values.map((value, category) => ({
    x: bar ? layout.barX(category, index) : layout.x(category),
    y: layout.y(value),
  }));
  const now = points(item, layout);
  const from = previous && previousLayout ? points(previous, previousLayout) : undefined;
  const entering = previousLayout !== undefined && previous === undefined;
  const creating = draw && !entering;
  const path = (points: Point[]) => points.map(({ x, y }, index) => `${index === 0 ? "M" : "L"} ${x} ${y}`).join(" ");

  return (
    <motion.g data-chart-series="" initial={entering ? { opacity: 0 } : false} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : SECONDS.exit }}>
      {!bar && (
        <motion.path d={reduced ? path(now) : undefined} data-chart-line="" fill="none" stroke={color} strokeWidth={2.5}
          initial={creating ? { d: path(from ?? now), pathLength: 0 } : from ? { d: path(from) } : false}
          animate={reduced ? undefined : { d: path(now), ...(creating ? { pathLength: 1 } : {}) }}
          transition={reduced ? still : { ...move, pathLength: { duration: SECONDS.draw, ease: "easeInOut" } }} />
      )}
      {now.map((point, category) => {
        const value = item.values[category]!;
        const old = from?.[category];
        const baseline = layout.y(0);
        const initialY = creating && bar ? baseline : old?.y;
        const oldBaseline = creating ? baseline : previousLayout?.y(0);
        const barGeometry = { x1: point.x, x2: point.x, y1: baseline, y2: point.y, strokeWidth: layout.barWidth };
        const label = { attrX: point.x, attrY: layout.labelY(category, index) };
        const initialLabel = {
          attrX: old?.x ?? point.x,
          attrY: creating && bar ? baseline - 9 : previousLayout?.labelY(category, index) ?? label.attrY,
        };
        return (
          <g key={category}>
            {bar ? (
              <motion.line {...(reduced ? barGeometry : {})} data-chart-bar="" stroke={color}
                initial={initialY === undefined ? false : {
                  x1: old?.x ?? point.x, x2: old?.x ?? point.x, y1: oldBaseline, y2: initialY,
                  strokeWidth: previousLayout?.barWidth ?? layout.barWidth,
                }}
                animate={reduced ? undefined : barGeometry} transition={reduced ? still : move} />
            ) : (
              <motion.g data-chart-point="" transform={reduced ? `translate(${point.x} ${point.y})` : undefined}
                initial={old ?? false} animate={reduced ? undefined : point} transition={reduced ? still : move}>
                <path d={markerShapes[index]} fill={color} />
              </motion.g>
            )}
            <PartEmphasis id={id} part={{ category, series: index }} reduced={reduced}>
              <motion.circle cx={point.x} cy={point.y} r={bar ? 7 : 9} fill="none" stroke={ink} strokeWidth={2}
                initial={false} animate={reduced ? undefined : { cx: point.x, cy: point.y }} transition={reduced ? still : move} />
            </PartEmphasis>
            <motion.text x={reduced ? label.attrX : undefined} y={reduced ? label.attrY : undefined} textAnchor="middle" direction="ltr"
              fill={bar ? ink : color} fontSize={11} fontWeight={600} className="tabular-nums" data-chart-value=""
              initial={initialY === undefined ? false : initialLabel}
              animate={reduced ? undefined : label} transition={reduced ? still : move}>
              <ValueLabel value={value} previous={previous?.values[category]} />
            </motion.text>
          </g>
        );
      })}
    </motion.g>
  );
}

function ValueLabel({ value, previous }: { value: number; previous?: number }) {
  const format = useMemo(() => chartCount(previous, value), [previous, value]);
  return format ? <CountingNumber key={value} format={format} svg /> : chartNumber(value);
}

function PartEmphasis({ id, part, reduced, children }: {
  id: string;
  part: ChartPart;
  reduced: boolean;
  children: ReactNode;
}) {
  const { cue, highlightedParts } = useStageScene();
  const highlighted = highlightedParts.some((mark) => mark.target === id && samePart(mark.part, part));
  const emphasis = highlighted || holdsEmphasis(cue, id, reduced, part);
  const pulse = cue?.animation === "indicate" || highlighted ? pulseKey(cue, id, reduced, part) : null;
  if (!emphasis && !pulse) return null;
  const end = emphasis ? 1 : 0;
  return (
    <motion.g key={pulse} data-chart-emphasis="" data-emphasis={emphasis ? "" : undefined} pointerEvents="none"
      initial={pulse ? { opacity: end } : false}
      animate={{ opacity: pulse ? [end, emphasis ? 0.4 : 1, end] : end }}
      transition={pulse ? { duration: SECONDS.pulse } : still}>
      {children}
    </motion.g>
  );
}
