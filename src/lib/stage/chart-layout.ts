import type { ChartProps } from "./ops/chart";

const western = new Intl.NumberFormat("ar-u-nu-latn", { useGrouping: true, maximumSignificantDigits: 17 });

export function chartNumber(value: number): string {
  return western.format(value === 0 ? 0 : value);
}

/** Count with the new label's precision, so integer data stays readable while it moves. */
export function chartCount(from: number | undefined, to: number): ((progress: number) => string) | null {
  if (from === undefined || from === to) return null;
  const precision = western.formatToParts(to).find(({ type }) => type === "fraction")?.value.length ?? 0;
  const format = new Intl.NumberFormat("ar-u-nu-latn", {
    useGrouping: true, maximumFractionDigits: Math.min(precision, 100), signDisplay: "negative",
  });
  return (progress) => progress >= 1 ? chartNumber(to) : format.format(from * (1 - progress) + to * progress);
}

export function chartLayout({ categories, series, refs, type }: ChartProps, rtl: boolean) {
  const values = [0, ...series.flatMap((item) => item.values), ...(refs ?? []).map(({ value }) => value)];
  const min = values.reduce((a, b) => Math.min(a, b));
  const max = values.reduce((a, b) => Math.max(a, b));
  const magnitude = Math.max(-min, max) || 1;
  // Work in powers of ten so finite values at either end of the number range can still be plotted.
  const unit = 10 ** Math.min(308, Math.floor(Math.log10(magnitude))) || magnitude;
  const low = min / unit;
  const high = (min === max ? 1 : max) / unit;
  const roughStep = (high - low) / 5;
  const power = 10 ** Math.floor(Math.log10(roughStep));
  const step = ([1, 2, 2.5, 5, 10].find((factor) => factor * power >= roughStep) ?? 10) * power;
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);

  const longestLabel = values.reduce((longest, value) => Math.max(longest, chartNumber(value).length), 0);
  const axisSpace = Math.max(64, longestLabel * 7 + 12);
  const top = 26;
  const bottom = 206;
  const categoryBaseline = bottom + 25;
  const categoryLabelHeight = 63;
  const height = categoryBaseline + categoryLabelHeight;
  const widthPerValue = Math.max(56, longestLabel * 8 + 12);
  const widthPerCategory = Math.max(100, widthPerValue * (type === "bar" ? series.length : 1));
  const width = Math.max(376, axisSpace * 2 + categories.length * widthPerCategory);
  const categoryWidth = (width - axisSpace * 2) / categories.length;
  const physical = (inline: number) => rtl ? width - inline : inline;
  const axisStart = physical(axisSpace);
  const axisEnd = physical(width - axisSpace);
  const x = (category: number) => physical(axisSpace + (category + 0.5) * categoryWidth);
  const yAt = (normalized: number) => top + (last - normalized / step) / (last - first) * (bottom - top);
  const y = (value: number) => yAt(value / unit);
  const ticks = Array.from({ length: last - first + 1 }, (_, index) => {
    const normalized = (first + index) * step;
    return { y: yAt(normalized), value: Number((normalized * unit).toPrecision(12)) };
  }).filter(({ value }) => Number.isFinite(value));

  const barSlot = categoryWidth * 0.88 / series.length;
  const barWidth = Math.min(36, barSlot * 0.78);
  const barX = (category: number, index: number) => {
    const offset = (index - (series.length - 1) / 2) * barSlot;
    return x(category) + (rtl ? -offset : offset);
  };

  const labelYs = categories.map((_, category) => {
    const labels = series.map(({ values }, index) => {
      const value = values[category]!;
      return { index, baseline: y(value) + (type === "bar" && value < 0 ? 15 : -9) };
    });
    if (type === "line") {
      // Keep nearby point labels legible, including clusters at the very bottom of the plot.
      labels.sort((a, b) => a.baseline - b.baseline);
      let floor = 0;
      for (const label of labels) {
        label.baseline = Math.max(label.baseline, floor);
        floor = label.baseline + 14;
      }
      const overflow = Math.max(0, labels.at(-1)!.baseline - (bottom + 15));
      for (const label of labels) label.baseline -= overflow;
      labels.sort((a, b) => a.index - b.index);
    }
    return labels.map(({ baseline }) => baseline);
  });
  const labelY = (category: number, index: number) => labelYs[category]![index]!;

  return {
    width, height, top, bottom, categoryBaseline, categoryLabelHeight, axisStart, axisEnd,
    categoryWidth, barWidth, barX, labelY, x, y, ticks,
  };
}

export type ChartLayout = ReturnType<typeof chartLayout>;
