/* VENDORED COPY. Do not edit here.
   Source: Becan-Learning/bcn-lk-agent-new, scene-engine/src/ops/chart.ts
   Commit: a708bd9a952edb82d0b7cd17ebeb93cd2f87aa0c (base of the issue #21 working tree)
   CONTRACT_VERSION: 5 (docs/contract.md in the agent repo)
   Re-vendor by copying op.ts, scene-state.ts and ops/*.ts as they are, dropping the ".js" suffix on
   their relative imports, together with scene-engine/fixtures/*.jsonl, and update this header. */
/** Chart props, changes and animation parts shared by the Scene Engine and the Stage. */
import { z } from "zod";

const label = z.string().min(1).max(40);
const value = z.number().finite();
const series = z.array(z.object({
  name: label,
  values: z.array(value).min(1).max(12),
}).strict()).min(1).max(5);
const matchingValueCounts = (categoryCount: number, data: z.infer<typeof series>) =>
  data.every(({ values }) => values.length === categoryCount);

export const ChartPropsSchema = z.object({
  type: z.enum(["bar", "line"]),
  categories: z.array(label).min(1).max(12),
  series,
  yLabel: label.optional(),
  refs: z.array(z.object({ value, label }).strict()).optional(),
}).strict().refine((chart) => matchingValueCounts(chart.categories.length, chart.series), {
  path: ["series"],
  message: "each series must have as many values as the chart has categories",
});
export type ChartProps = z.infer<typeof ChartPropsSchema>;

export const SetDataChangeSchema = z.object({ setData: z.object({ series }).strict() }).strict();
export const ChartPartSchema = z.object({
  category: z.number().int().min(0),
  series: z.number().int().min(0).optional(),
}).strict();
export type ChartPart = z.infer<typeof ChartPartSchema>;

export function checkChartPart(chart: ChartProps, part: ChartPart): string | null {
  if (part.category >= chart.categories.length) return `chart category ${part.category} is out of range`;
  if (part.series !== undefined && part.series >= chart.series.length) return `chart series ${part.series} is out of range`;
  return null;
}

export function sameChartPart(a: ChartPart, b: ChartPart): boolean {
  return a.category === b.category && a.series === b.series;
}

type SetDataChange = z.infer<typeof SetDataChangeSchema>;

export function checkChartChange(chart: ChartProps, change: SetDataChange): string | null {
  return matchingValueCounts(chart.categories.length, change.setData.series)
    ? null : `each series must have as many values as the chart has categories (${chart.categories.length})`;
}

/** The preceding series let the Stage animate an update received in the same batch as the add. */
export interface ChartState {
  props: ChartProps;
  previousSeries?: ChartProps["series"];
}

export function updateChart<T extends ChartState>(chart: T, change: SetDataChange): T {
  return {
    ...chart,
    previousSeries: chart.props.series,
    props: { ...chart.props, series: change.setData.series },
  };
}
