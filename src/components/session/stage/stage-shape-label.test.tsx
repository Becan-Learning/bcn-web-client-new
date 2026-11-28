// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it } from "vitest";
import ar from "../../../../messages/ar.json";
import { foldOps, type StageState } from "@/lib/stage/stage";
import { StageMotionProvider } from "./motion-context";
import { Stage } from "./stage";

const anchor = { speech: "sp_1", char: 0 };
const axes = (props = {}) => ({
  op: "add", id: "ax", kind: "axes", region: "figure", layer: "scene", meaning: "مساحة الدفعات", anchor,
  props: { xRange: [0, 4], yRange: [0, 6], hidden: true, ...props },
});
const batch = (id: string, from: [number, number], to: [number, number], label?: string, extra = {}) => ({
  op: "add", id, kind: "shape", region: "figure", layer: "scene", meaning: `دفعة ${id}`, anchor, ...extra,
  props: { axes: "ax", shape: "rect", from, to, filled: true, ...(label ? { label } : {}) },
});
const move = (target: string, by: [number, number]) => ({ op: "move", id: `move-${target}`, target, by, anchor });

beforeEach(() => {
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

function stage(state: StageState, reduced = true) {
  return (
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="UTC">
      <StageMotionProvider reduced={reduced} rtl>
        <Stage state={state} />
      </StageMotionProvider>
    </NextIntlClientProvider>
  );
}

type Box = { x: number; y: number; width: number; height: number };
const box = (node: Element): Box => ({
  x: Number(node.getAttribute("x")),
  y: Number(node.getAttribute("y")),
  width: Number(node.getAttribute("width")),
  height: Number(node.getAttribute("height")),
});
const within = (inner: Box, outer: Box) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;
const shapeOf = (root: ParentNode, id: string) => root.querySelector(`[data-element-id="${id}"]`)!;
const labelOf = (root: ParentNode, id: string) => shapeOf(root, id).querySelector("foreignObject")!;
const fontSize = (label: Element) => Number.parseFloat(label.querySelector<HTMLElement>("[data-shape-label]")!.style.fontSize);

const drawn = foldOps([axes(), batch("b1", [1, 0], [3, 2], "2,000 @ 20"), batch("b2", [1, 2], [3, 5], "3,000 @ 25")]);

it("draws the label centred inside its rect, in the ink role at a size that fits", () => {
  const { container } = render(stage(drawn));
  const rect = box(shapeOf(container, "b1").querySelector("rect")!);
  const label = box(labelOf(container, "b1"));
  expect(within(label, rect)).toBe(true);
  expect(label.x + label.width / 2).toBeCloseTo(rect.x + rect.width / 2);
  expect(label.y + label.height / 2).toBeCloseTo(rect.y + rect.height / 2);
  const text = labelOf(container, "b1").querySelector<HTMLElement>("[data-shape-label]")!;
  expect(text.textContent).toBe("2,000 @ 20");
  expect(text.className).toContain("text-ink");
  expect(text.className).toContain("truncate");
  expect(fontSize(labelOf(container, "b1"))).toBeGreaterThanOrEqual(10);
  expect(shapeOf(container, "b1").getAttribute("aria-label")).toBe("دفعة b1");
});

it("keeps the label inside the rect after the rect moves, and the label moves with it", () => {
  const { container, rerender } = render(stage(drawn));
  const before = { rect: box(shapeOf(container, "b2").querySelector("rect")!), label: box(labelOf(container, "b2")) };
  rerender(stage(foldOps([move("b2", [0, -2])], drawn)));
  const rect = box(shapeOf(container, "b2").querySelector("rect")!);
  const label = box(labelOf(container, "b2"));
  expect(rect.y).toBeGreaterThan(before.rect.y);
  expect(label.y - before.label.y).toBeCloseTo(rect.y - before.rect.y);
  expect(within(label, rect)).toBe(true);
  // The label sits in the same group as the rect, so it slides, fades and pulses with it.
  expect(labelOf(container, "b2").closest("[data-element-id]")).toBe(shapeOf(container, "b2"));
});

it("changes the text and the size with the shape when it transforms into a smaller labelled shape", async () => {
  const { container, rerender } = render(stage(drawn));
  const before = fontSize(labelOf(container, "b2"));
  const smaller = batch("b2-rest", [1, 2], [3, 2.6], "1,500 @ 25");
  rerender(stage(foldOps([{ op: "transform", id: "t", target: "b2", to: smaller, anchor }], drawn)));
  await waitFor(() => expect(container.querySelector('[data-element-id="b2"]')).toBeNull());
  const label = labelOf(container, "b2-rest");
  expect(label.textContent).toBe("1,500 @ 25");
  expect(fontSize(label)).toBeLessThan(before);
  expect(within(box(label), box(shapeOf(container, "b2-rest").querySelector("rect")!))).toBe(true);
});

it("fades the label out with its shape", async () => {
  const { container, rerender } = render(stage(drawn, false));
  rerender(stage(foldOps([{ op: "remove", id: "r", target: "b1", anchor }], drawn), false));
  const leaving = shapeOf(container, "b1") as SVGGElement;
  expect(leaving.contains(labelOf(container, "b1"))).toBe(true);
  await waitFor(() => expect(Number(leaving.style.opacity)).toBeLessThan(1));
  await waitFor(() => expect(container.querySelector('[data-element-id="b1"]')).toBeNull());
  expect(container.querySelector('[data-element-id="b2"]')).not.toBeNull();
});

it("draws a label in a circle inside its inscribed rectangle", () => {
  const circle = { ...batch("c", [0, 0], [1, 1]), props: { axes: "ax", shape: "circle", center: [2, 3], radius: 1.5, label: "الباقي" } };
  const { container } = render(stage(foldOps([axes(), circle])));
  const ellipse = shapeOf(container, "c").querySelector("ellipse")!;
  const [cx, cy, rx, ry] = ["cx", "cy", "rx", "ry"].map((a) => Number(ellipse.getAttribute(a)));
  const half = Math.SQRT1_2;
  expect(within(box(labelOf(container, "c")), { x: cx! - rx! * half, y: cy! - ry! * half, width: 2 * rx! * half, height: 2 * ry! * half })).toBe(true);
});

it("draws a shape without a label as before, and cuts one that cannot fit with an ellipsis", () => {
  const { container } = render(stage(foldOps([axes(), batch("plain", [1, 0], [3, 2]), batch("tiny", [0, 0], [0.5, 1], "دفعة كبيرة جدا جدا")])));
  expect(shapeOf(container, "plain").querySelector("foreignObject")).toBeNull();
  const tiny = labelOf(container, "tiny").querySelector("[data-shape-label]")!;
  expect(tiny.textContent!.endsWith("…")).toBe(true);
});

it("draws hidden axes with no lines, ticks, numbers, labels or grid, but keeps the shapes on them", () => {
  const withEverything = foldOps([axes({ grid: true, xLabel: "x", yLabel: "y" }), batch("b1", [1, 0], [3, 2], "2,000 @ 20")]);
  const { container } = render(stage(withEverything));
  const panel = container.querySelector('[data-axes-id="ax"]')!;
  expect(panel.getAttribute("data-axes-hidden")).toBe("true");
  expect(panel.querySelector("[data-axes]")).toBeNull();
  expect(panel.querySelector("[data-axes-labels]")).toBeNull();
  expect(panel.querySelectorAll("line")).toHaveLength(0);
  expect([...panel.querySelectorAll("text")]).toHaveLength(0);
  expect(panel.querySelector('[data-element-id="b1"]')).not.toBeNull();

  const shown = render(stage(foldOps([axes({ hidden: undefined })])));
  expect(shown.container.querySelector("[data-axes]")).not.toBeNull();
  expect(shown.container.querySelector('[data-axes-id="ax"]')!.hasAttribute("data-axes-hidden")).toBe(false);
});
