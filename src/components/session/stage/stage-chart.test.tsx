// @vitest-environment jsdom
import { cleanup, render, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../messages/ar.json";
import { foldOps, type StageState } from "@/lib/stage/stage";
import { StageMotionProvider } from "./motion-context";
import { Stage } from "./stage";

const anchor = { speech: "sp_1", char: 0 };
const chart = {
  op: "add", id: "methods", kind: "chart", region: "board", layer: "scene", meaning: "تكلفة المنصرف",
  anchor, wide: true, enter: "create",
  props: {
    type: "bar",
    categories: ["FIFO", "LIFO"],
    series: [{ name: "المنصرف", values: [1000, 2000] }, { name: "الرصيد", values: [1500, 1000] }],
    yLabel: "ريال", refs: [{ value: 500, label: "حد" }],
  },
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stage(state: StageState, { reduced = true, rtl = true } = {}) {
  return (
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="UTC">
      <StageMotionProvider reduced={reduced} rtl={rtl}>
        <Stage state={state} />
      </StageMotionProvider>
    </NextIntlClientProvider>
  );
}

const bars = (root: Element) => [...root.querySelectorAll("[data-chart-bar]")];
const numberAttr = (element: Element, attr: string) => Number(element.getAttribute(attr));
const height = (bar: Element) => Math.abs(numberAttr(bar, "y1") - numberAttr(bar, "y2"));

it("scales grouped bars from zero, lays out RTL categories, and renders the reference and legend", () => {
  const drawn = foldOps([chart]);
  const { getByRole, rerender, getByText } = render(stage(drawn));
  const svg = getByRole("img", { name: chart.meaning });
  expect(svg.closest('[data-slot="wide-board"]')).not.toBeNull();
  expect(within(svg).getAllByText("1,000").length).toBeGreaterThan(0);
  expect(within(svg).getByText("حد")).toBeTruthy();
  expect(getByText("ريال")).toBeTruthy();
  expect(getByText("الرصيد")).toBeTruthy();
  const [fifo, lifo] = bars(svg);
  expect(height(lifo!)).toBeCloseTo(2 * height(fifo!));
  expect(numberAttr(fifo!, "y1")).toBe(numberAttr(lifo!, "y1"));
  expect(numberAttr(fifo!, "x1")).toBeGreaterThan(numberAttr(lifo!, "x1"));
  rerender(stage(drawn, { rtl: false }));
  const [ltrFifo, ltrLifo] = bars(svg);
  expect(numberAttr(ltrFifo!, "x1")).toBeLessThan(numberAttr(ltrLifo!, "x1"));
});

const update = {
  op: "update", id: "refreshed", target: "methods", anchor,
  change: { setData: { series: [{ name: "المنصرف", values: [1800, 2000] }] } },
};

const labels = (root: Element) => [...root.querySelectorAll("[data-chart-value]")];
const numberText = (element: Element) => Number(element.textContent?.replaceAll(",", ""));

it("grows bars from the baseline, then moves them and counts the labels on setData", async () => {
  const drawn = foldOps([chart]);
  const { getByRole, rerender } = render(stage(drawn, { reduced: false }));
  const svg = getByRole("img", { name: chart.meaning });
  const firstBar = bars(svg)[0]!;
  const label = labels(svg)[0]!;
  expect(height(firstBar)).toBe(0);
  await waitFor(() => expect(height(firstBar)).toBeCloseTo(90));

  rerender(stage(foldOps([update], drawn), { reduced: false }));
  expect(numberText(label)).toBe(1000);
  await waitFor(() => {
    expect(height(firstBar)).toBeGreaterThan(90);
    expect(height(firstBar)).toBeLessThan(162);
    expect(label.textContent).toMatch(/^1,\d{3}$/);
    expect(numberText(label)).toBeGreaterThan(1000);
    expect(numberText(label)).toBeLessThan(1800);
  });
  await waitFor(() => {
    expect(height(firstBar)).toBeCloseTo(162);
    expect(label.textContent).toBe("1,800");
  });
});

it("shows the updated bars and labels immediately with reduced motion", () => {
  const drawn = foldOps([chart]);
  const { getByRole, rerender } = render(stage(drawn));
  const svg = getByRole("img", { name: chart.meaning });
  expect(height(bars(svg)[0]!)).toBeCloseTo(90);

  rerender(stage(foldOps([update], drawn)));
  expect(bars(svg)).toHaveLength(2);
  expect(height(bars(svg)[0]!)).toBeCloseTo(162);
  expect(labels(svg).map((label) => label.textContent)).toEqual(["1,800", "2,000"]);
});

it("fades a removed series out and an added series in", async () => {
  const drawn = foldOps([chart]);
  const { getByRole, rerender } = render(stage(drawn, { reduced: false }));
  const svg = getByRole("img", { name: chart.meaning });
  const reducedSeries = foldOps([update], drawn);
  const exitingBar = bars(svg)[2]!;
  rerender(stage(reducedSeries, { reduced: false }));
  expect(bars(svg)).toHaveLength(4);
  await waitFor(() => {
    const fading = Number(exitingBar.closest<SVGGElement>("[data-chart-series]")?.style.opacity);
    expect(fading).toBeGreaterThan(0);
    expect(fading).toBeLessThan(1);
  });
  await waitFor(() => expect(bars(svg)).toHaveLength(2));

  const restored = { ...update, id: "restore-series", change: { setData: { series: chart.props.series } } };
  rerender(stage(foldOps([restored], reducedSeries), { reduced: false }));
  const enteringSeries = bars(svg)[2]!.closest<SVGGElement>("[data-chart-series]")!;
  expect(enteringSeries.style.opacity).toBe("0");
  await waitFor(() => expect(enteringSeries.style.opacity).toBe("1"));
});

it("draws the lines and moves the points when signed and fractional values change", async () => {
  const addLine = { ...chart, props: { ...chart.props, type: "line", series: [
    { name: "المنصرف", values: [-1000, 2000] },
  ] } };
  const drawn = foldOps([addLine]);
  const { getByRole, rerender } = render(stage(drawn, { reduced: false }));
  const svg = getByRole("img", { name: chart.meaning });
  const path = svg.querySelector("[data-chart-line]")!;
  const point = svg.querySelector<SVGGElement>("[data-chart-point]")!;
  const originalPath = path.getAttribute("d");
  const originalPoint = point.style.transform;
  const initialDash = path.getAttribute("stroke-dasharray");
  expect(initialDash).toBe("0 1");
  await waitFor(() => expect(path.getAttribute("stroke-dasharray")).toBe("1 1"));

  const changed = { ...update, change: { setData: { series: [{ name: "المنصرف", values: [-500.25, 2000] }] } } };
  rerender(stage(foldOps([changed], drawn), { reduced: false }));
  await waitFor(() => {
    expect(path.getAttribute("d")).not.toBe(originalPath);
    expect(point.style.transform).not.toBe(originalPoint);
    expect(labels(svg)[0]!.textContent?.replace(/\p{Cf}/gu, "")).toBe("-500.25");
  });
});

it("marks the named category or series and assigns only chart tokens in series order", () => {
  const allSeries = Array.from({ length: 5 }, (_, i) => ({ name: `سلسلة ${i + 1}`, values: [i, i + 1] }));
  const add = { ...chart, props: { ...chart.props, series: allSeries } };
  const highlight = {
    op: "animate", id: "group", target: chart.id, animation: "highlight", part: { category: 1 }, anchor,
  };
  const indicate = {
    op: "animate", id: "single", target: chart.id, animation: "indicate", part: { category: 0, series: 4 }, anchor,
  };
  const drawn = foldOps([add, highlight, indicate]);
  const { getByRole, rerender } = render(stage(drawn));
  const svg = getByRole("img", { name: chart.meaning });
  expect(bars(svg).map((bar) => bar.getAttribute("stroke"))).toEqual(
    allSeries.flatMap((_, i) => [`var(--chart-${i + 1})`, `var(--chart-${i + 1})`]),
  );
  const marks = () => [...svg.querySelectorAll("[data-emphasis]")];
  expect(marks().map((mark) => mark.firstElementChild?.tagName)).toEqual(["rect", "circle"]);

  const shrink = foldOps([update, { ...highlight, id: "off", off: true }], drawn);
  rerender(stage(shrink));
  expect(marks()).toHaveLength(0);
});

it("restores the last shown chart without replaying its update and animates subsequent updates", async () => {
  const drawn = foldOps([chart, update]);
  const { getByRole, rerender } = render(stage(drawn, { reduced: false }));
  const aside = foldOps([{ op: "scene", action: "new", id: "aside", anchor }], drawn);
  rerender(stage(aside, { reduced: false }));
  const restored = foldOps([{ op: "scene", action: "restore", id: "restored", anchor }], aside);
  rerender(stage(restored, { reduced: false }));

  const svg = getByRole("img", { name: chart.meaning });
  expect(height(bars(svg)[0]!)).toBeCloseTo(162);
  expect(labels(svg)[0]!.textContent).toBe("1,800");

  const next = { ...update, id: "next", change: { setData: { series: [{ name: "المنصرف", values: [1400, 2000] }] } } };
  rerender(stage(foldOps([next], restored), { reduced: false }));
  expect(labels(svg)[0]!.textContent).toBe("1,800");
  await waitFor(() => expect(labels(svg)[0]!.textContent).toBe("1,400"));
});

it("pulses the indicated part with normal motion and takes the pulse away at the end", async () => {
  const drawn = foldOps([chart]);
  const { getByRole, rerender } = render(stage(drawn, { reduced: false }));
  const indicate = {
    op: "animate", id: "pulse", target: chart.id, animation: "indicate", part: { category: 1 }, anchor,
  };
  rerender(stage(foldOps([indicate], drawn), { reduced: false }));
  const svg = getByRole("img", { name: chart.meaning });
  const pulse = svg.querySelector<SVGGElement>("[data-chart-emphasis]")!;
  expect(pulse.style.opacity).toBe("0");
  await waitFor(() => expect(Number(pulse.style.opacity)).toBeGreaterThan(0));
  await waitFor(() => expect(pulse.style.opacity).toBe("0"));
});

it("separates nearby line labels and groups large numbers with Western digits", () => {
  const addLine = { ...chart, props: { ...chart.props, type: "line", series: [
    { name: "أ", values: [50, 1_200_000_000_000] },
    { name: "ب", values: [51, 1_250_000_000_000] },
  ] } };
  const { getByRole } = render(stage(foldOps([addLine])));
  const svg = getByRole("img", { name: chart.meaning });
  const [first, large, second, larger] = labels(svg);
  expect(large!.textContent).toBe("1,200,000,000,000");
  expect(larger!.textContent).toBe("1,250,000,000,000");
  expect(Math.abs(numberAttr(first!, "y") - numberAttr(second!, "y"))).toBeGreaterThanOrEqual(14);
});
