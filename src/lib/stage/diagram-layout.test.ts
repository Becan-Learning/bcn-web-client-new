import { expect, it } from "vitest";
import { BOX, diagramLayout, diagramTimeline, pointAt, type DiagramBox } from "./diagram-layout";
import type { DiagramProps } from "./ops/diagram";

const LAYOUTS = ["row", "fan", "tree", "cycle"] as const;
const nodes = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `n${i}`, label: `عقدة ${i}` }));
const props = (layout: DiagramProps["layout"], count: number): DiagramProps => ({
  layout,
  nodes: nodes(count),
  // A tree with two children for each node, so it has several levels and leaves.
  ...(layout === "tree"
    ? { edges: nodes(count).slice(1).map((_, i) => ({ from: `n${Math.floor(i / 2)}`, to: `n${i + 1}` })) }
    : {}),
});
const overlap = (a: DiagramBox, b: DiagramBox) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const byId = (boxes: DiagramBox[], id: string) => boxes.find((box) => box.id === id)!;

/** The grid is scaled into its slot; at 1920 x 1080 a slot is the Stage's main column. */
const scaleInto = (layout: { width: number; height: number }, slotWidth: number, slotHeight: number) =>
  Math.min(slotWidth / layout.width, slotHeight / layout.height);

for (const layout of LAYOUTS) {
  for (const rtl of [true, false]) {
    it(`${layout} places 1 to 12 nodes inside the grid without overlap, in ${rtl ? "Arabic" : "English"}`, () => {
      for (let count = 1; count <= 12; count++) {
        const placed = diagramLayout(props(layout, count), rtl);
        expect(placed.boxes).toHaveLength(count);
        placed.boxes.forEach((box, i) => {
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.y).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(placed.width);
          expect(box.y + box.height).toBeLessThanOrEqual(placed.height);
          for (const other of placed.boxes.slice(i + 1)) expect(overlap(box, other), `${layout} ${count}`).toBe(false);
        });
        for (const route of placed.routes) {
          expect(route.points.length).toBeGreaterThanOrEqual(2);
          for (const { x, y } of route.points) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(placed.width);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThanOrEqual(placed.height);
          }
        }
      }
    });
  }

  it(`${layout} at 1920 x 1080 keeps boxes at least 100 px wide and apart, for 12 nodes`, () => {
    const placed = diagramLayout(props(layout, 12), true);
    const scale = scaleInto(placed, 1280, 1080);
    expect(BOX.width * scale).toBeGreaterThan(100);
    placed.boxes.forEach((box, i) => {
      for (const other of placed.boxes.slice(i + 1)) expect(overlap(box, other)).toBe(false);
    });
  });
}

it("row reads from the start side: first node on the right in Arabic, on the left in English", () => {
  const arabic = diagramLayout(props("row", 3), true).boxes;
  const english = diagramLayout(props("row", 3), false).boxes;
  expect(byId(arabic, "n0").x).toBeGreaterThan(byId(arabic, "n1").x);
  expect(byId(arabic, "n1").x).toBeGreaterThan(byId(arabic, "n2").x);
  expect(byId(english, "n0").x).toBeLessThan(byId(english, "n1").x);
  expect(byId(english, "n1").x).toBeLessThan(byId(english, "n2").x);
});

it("row wraps a long row onto a second line that starts on the start side again", () => {
  const { boxes, routes } = diagramLayout(props("row", 7), true);
  expect(new Set(boxes.map(({ y }) => y)).size).toBe(2);
  expect(byId(boxes, "n4").y).toBeGreaterThan(byId(boxes, "n3").y);
  expect(byId(boxes, "n4").x).toBe(byId(boxes, "n0").x);
  const wrap = routes.find(({ from }) => from === "n3")!;
  expect(new Set(wrap.points.map(({ y }) => y)).size).toBeGreaterThan(2);
});

it("fan puts the hub on the start side and stacks the other nodes on the end side", () => {
  for (const [rtl, side] of [[true, 1], [false, -1]] as const) {
    const { boxes, routes, height } = diagramLayout(props("fan", 5), rtl);
    const hub = byId(boxes, "n0");
    const spokes = boxes.slice(1);
    for (const spoke of spokes) expect(Math.sign(hub.x - spoke.x)).toBe(side);
    expect(new Set(spokes.map(({ x }) => x)).size).toBe(1);
    expect(spokes.map(({ y }) => y)).toEqual([...spokes.map(({ y }) => y)].sort((a, b) => a - b));
    expect(hub.y + hub.height / 2).toBeCloseTo(height / 2);
    expect(routes.map(({ from, to }) => `${from}>${to}`)).toEqual(["n0>n1", "n0>n2", "n0>n3", "n0>n4"]);
  }
});

it("tree puts parents above their children, centred, with the first child on the start side", () => {
  const { boxes } = diagramLayout(props("tree", 3), true);
  const [root, first, second] = [byId(boxes, "n0"), byId(boxes, "n1"), byId(boxes, "n2")];
  expect(root.y).toBeLessThan(first.y);
  expect(first.y).toBe(second.y);
  expect(first.x).toBeGreaterThan(second.x);
  expect(root.x + root.width / 2).toBeCloseTo((first.x + second.x + first.width) / 2);
});

it("tree starts a separate tree for each node without a parent", () => {
  const { boxes } = diagramLayout({ layout: "tree", nodes: nodes(3), edges: [{ from: "n0", to: "n1" }] }, false);
  expect(byId(boxes, "n0").y).toBe(byId(boxes, "n2").y);
  expect(byId(boxes, "n0").x).toBeLessThan(byId(boxes, "n2").x);
});

it("cycle starts at the top and goes round the reading way: clockwise in English, counter-clockwise in Arabic", () => {
  for (const [rtl, side] of [[false, 1], [true, -1]] as const) {
    const { boxes, width } = diagramLayout(props("cycle", 4), rtl);
    const first = byId(boxes, "n0");
    const second = byId(boxes, "n1");
    expect(first.x + first.width / 2).toBeCloseTo(width / 2);
    expect(first.y).toBeLessThan(second.y);
    expect(Math.sign(second.x - first.x)).toBe(side);
  }
});

it("cycle closes the ring with an arrow from the last node to the first, and two nodes make two arrows", () => {
  expect(diagramLayout(props("cycle", 3), false).routes.map(({ from, to }) => `${from}>${to}`)).toEqual(["n0>n1", "n1>n2", "n2>n0"]);
  const pair = diagramLayout(props("cycle", 2), false);
  expect(pair.routes.map(({ from, to }) => `${from}>${to}`)).toEqual(["n0>n1", "n1>n0"]);
  expect(diagramLayout(props("cycle", 1), false).routes).toEqual([]);
});

it("every arrow ends in a head at the end of its line, outside the boxes", () => {
  for (const layout of LAYOUTS) {
    const placed = diagramLayout(props(layout, 6), true);
    for (const route of placed.routes) {
      expect(route.head[0]).toEqual(route.points.at(-1));
      for (const box of placed.boxes)
        expect(route.points.some(({ x, y }) => x > box.x + 1 && x < box.x + box.width - 1 && y > box.y + 1 && y < box.y + box.height - 1)).toBe(false);
    }
  }
});

it("re-flows when a node is added: the row grows and the nodes keep their order", () => {
  const before = diagramLayout(props("row", 3), true);
  const after = diagramLayout(props("row", 4), true);
  expect(after.width).toBeGreaterThan(before.width);
  expect(after.boxes).toHaveLength(4);
  expect(byId(after.boxes, "n0").x).toBeGreaterThan(byId(after.boxes, "n3").x);
  expect(byId(after.boxes, "n0").x).not.toBe(byId(before.boxes, "n0").x);
});

it("walks along a line by its length and orders the draw timeline by node", () => {
  const line = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 30 }];
  expect(pointAt(line, 0)).toEqual({ x: 0, y: 0 });
  expect(pointAt(line, 0.25)).toEqual({ x: 10, y: 0 });
  expect(pointAt(line, 0.625)).toEqual({ x: 10, y: 15 });
  expect(pointAt(line, 1)).toEqual({ x: 10, y: 30 });
  const { nodes: starts, edges } = diagramTimeline(props("cycle", 3), 1);
  expect([...starts.values()]).toEqual([0, 1, 2]);
  expect(edges.get("n0>n1")).toBe(0.5);
  expect(edges.get("n2>n0")).toBe(3);
});
