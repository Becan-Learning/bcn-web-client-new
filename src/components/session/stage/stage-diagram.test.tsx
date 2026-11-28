// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "../../../../messages/en.json";
import ar from "../../../../messages/ar.json";
import { DIAGRAM_ICONS } from "@/lib/stage/ops/diagram";
import { foldOps, type StageState } from "@/lib/stage/stage";
import { BOARD_ICON_MAP } from "../board/icon-map.generated";
import { StageMotionProvider } from "./motion-context";
import { Stage } from "./stage";

const anchor = { speech: "sp_1", char: 0 };
const diagram = {
  op: "add", id: "purchase", kind: "diagram", region: "board", layer: "scene", meaning: "مراحل الشراء",
  anchor, wide: true, enter: "create",
  props: {
    layout: "row",
    nodes: [
      { id: "indent", label: "طلب الشراء", sub: "من القسم الطالب", icon: "clipboard" },
      { id: "tender", label: "طرح المناقصة", icon: "megaphone" },
      { id: "award", label: "ترسية العرض" },
    ],
  },
};
const addNode = {
  op: "update", id: "update-1", target: "purchase", anchor,
  change: { addNode: { node: { id: "contract", label: "التعاقد", icon: "contract" } } },
};
const travel = {
  op: "animate", id: "animate-1", target: "purchase", animation: "travel", part: { edge: ["indent", "tender"] }, anchor,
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
    <NextIntlClientProvider locale={rtl ? "ar" : "en"} messages={rtl ? ar : en} timeZone="UTC">
      <StageMotionProvider reduced={reduced} rtl={rtl}>
        <Stage state={state} />
      </StageMotionProvider>
    </NextIntlClientProvider>
  );
}

const node = (root: Element, id: string) => root.querySelector(`[data-diagram-node="${id}"]`)!;
/** The box's place: a reduced-motion box sits at a translate(x y) of its wrapper. */
const position = (root: Element, id: string) => {
  const [x, y] = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(node(root, id).parentElement!.getAttribute("transform")!)!.slice(1).map(Number);
  return { x: x!, y: y! };
};
const edges = (root: Element) => [...root.querySelectorAll("[data-diagram-edge]")].map((edge) => edge.getAttribute("data-diagram-edge"));

it("every curated diagram icon exists in the board icon catalogue the web client ships", () => {
  expect(DIAGRAM_ICONS.filter((name) => !Object.hasOwn(BOARD_ICON_MAP, name))).toEqual([]);
});

it("draws the boxes with labels, captions and icons, the arrows between them, in its own wide row", () => {
  const { getByRole, getByText } = render(stage(foldOps([diagram])));
  const svg = getByRole("img", { name: diagram.meaning });
  expect(svg.closest('[data-slot="wide-board"]')).not.toBeNull();
  expect(getByText("طلب الشراء")).toBeTruthy();
  expect(getByText("من القسم الطالب")).toBeTruthy();
  expect(node(svg, "indent").querySelector('[data-diagram-icon="clipboard"]')).not.toBeNull();
  expect(node(svg, "award").querySelector("[data-diagram-icon]")).toBeNull();
  expect(edges(svg)).toEqual(["indent>tender", "tender>award"]);
  expect(svg.querySelector("desc")!.textContent).toContain("من طلب الشراء إلى طرح المناقصة");
});

it("reads from the start side: the first node is on the right in Arabic and on the left in English", () => {
  const drawn = foldOps([diagram]);
  const { getByRole, rerender } = render(stage(drawn));
  const svg = getByRole("img", { name: diagram.meaning });
  expect(position(svg, "indent").x).toBeGreaterThan(position(svg, "tender").x);
  expect(position(svg, "tender").x).toBeGreaterThan(position(svg, "award").x);
  rerender(stage(drawn, { rtl: false }));
  expect(position(svg, "indent").x).toBeLessThan(position(svg, "tender").x);
  expect(position(svg, "tender").x).toBeLessThan(position(svg, "award").x);
});

it("places each layout's boxes apart, with the fan's hub on the start side", () => {
  const nodes = Array.from({ length: 6 }, (_, i) => ({ id: `n${i}`, label: `عقدة ${i}` }));
  const fan = { ...diagram, props: { layout: "fan", nodes } };
  const { getByRole } = render(stage(foldOps([fan])));
  const svg = getByRole("img", { name: diagram.meaning });
  expect(svg.getAttribute("data-diagram-layout")).toBe("fan");
  const hub = position(svg, "n0");
  for (let i = 1; i < 6; i++) expect(hub.x).toBeGreaterThan(position(svg, `n${i}`).x);
  expect(edges(svg)).toHaveLength(5);
});

it("re-flows on addNode: the new box and its arrow appear and the others take their new places", () => {
  const drawn = foldOps([diagram]);
  const { getByRole, rerender } = render(stage(drawn));
  const svg = getByRole("img", { name: diagram.meaning });
  const before = position(svg, "indent");
  rerender(stage(foldOps([addNode], drawn)));
  expect(node(svg, "contract")).not.toBeNull();
  expect(edges(svg)).toEqual(["indent>tender", "tender>award", "award>contract"]);
  expect(position(svg, "indent")).not.toEqual(before);
  expect(position(svg, "contract").x).toBeLessThan(position(svg, "award").x);
});

it("pops the new box in and draws its arrow with motion, while the first boxes appear in order", async () => {
  const drawn = foldOps([diagram]);
  const { getByRole, rerender } = render(stage(drawn, { reduced: false }));
  const svg = getByRole("img", { name: diagram.meaning });
  const pop = (id: string) => node(svg, id).parentElement as unknown as SVGGElement;
  expect(Number(pop("award").style.opacity)).toBe(0);
  await waitFor(() => expect(Number(pop("award").style.opacity)).toBe(1), { timeout: 3000 });

  rerender(stage(foldOps([addNode], drawn), { reduced: false }));
  expect(Number(pop("contract").style.opacity)).toBe(0);
  const line = svg.querySelector('[data-diagram-edge="award>contract"] [data-diagram-line]')!;
  expect(line.getAttribute("stroke-dasharray")).toBe("0 1");
  await waitFor(() => expect(Number(pop("contract").style.opacity)).toBe(1));
  await waitFor(() => expect(line.getAttribute("stroke-dasharray")).toBe("1 1"), { timeout: 3000 });
});

it("runs one marker along the edge once on travel, then takes it away", async () => {
  const drawn = foldOps([diagram]);
  const { getByRole, rerender } = render(stage(drawn, { reduced: false }));
  const svg = getByRole("img", { name: diagram.meaning });
  expect(svg.querySelector("[data-diagram-travel]")).toBeNull();
  rerender(stage(foldOps([travel], drawn), { reduced: false }));
  const dot = svg.querySelector("[data-diagram-travel]")!;
  expect(dot).not.toBeNull();
  expect(dot.classList.contains("text-aubergine-soft")).toBe(true);
  const start = dot.getAttribute("cx");
  await waitFor(() => expect(dot.getAttribute("cx")).not.toBe(start));
  await waitFor(() => expect(svg.querySelector("[data-diagram-travel]")).toBeNull(), { timeout: 3000 });
});

it("shows only the end state under reduced motion: no marker travels and the target box is marked instead", () => {
  const drawn = foldOps([diagram]);
  const { getByRole, rerender } = render(stage(drawn));
  const svg = getByRole("img", { name: diagram.meaning });
  expect(svg.querySelector("[data-diagram-arrived]")).toBeNull();
  rerender(stage(foldOps([travel], drawn)));
  expect(svg.querySelector("[data-diagram-travel]")).toBeNull();
  expect(node(svg, "tender").querySelector("[data-diagram-arrived]")).not.toBeNull();
  expect(node(svg, "indent").querySelector("[data-diagram-arrived]")).toBeNull();
  expect(svg.querySelectorAll("[data-diagram-line]")).toHaveLength(0);
  expect(svg.querySelectorAll("[data-diagram-edge] path")).toHaveLength(4);
});

it("marks a node that is highlighted or indicated", () => {
  const highlight = { op: "animate", id: "animate-2", target: "purchase", animation: "highlight", part: { node: "award" }, anchor };
  const { getByRole } = render(stage(foldOps([diagram, highlight])));
  const svg = getByRole("img", { name: diagram.meaning });
  expect(node(svg, "award").querySelector("[data-emphasis]")).not.toBeNull();
  expect(node(svg, "tender").querySelector("[data-emphasis]")).toBeNull();
});

it("draws a diagram with no motion at all under reduced motion, even for create", () => {
  const { getByRole } = render(stage(foldOps([diagram])));
  const svg = getByRole("img", { name: diagram.meaning });
  expect(svg.querySelectorAll("[data-diagram-node]")).toHaveLength(3);
  expect(svg.innerHTML).not.toContain("opacity: 0");
});
