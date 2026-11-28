import { diagramEdges, type DiagramEdge, type DiagramNode, type DiagramProps } from "./ops/diagram";

/* تخطيط المخطط: دالة نقيّة تضع الصناديق في شبكة مجرّدة، ويكبّرها الـSVG أو يصغّرها لتناسب موضعها.
   النموذج لا يعطي مواقع أبدًا: `layout` وترتيب العقد يقرّران كل شيء. تُحسب الهندسة كلها
   من اليسار إلى اليمين ثم تُعكس أفقيًا في العربية، فيكون «الأول» دائمًا في جهة البداية
   وتدور الحلقة باتجاه القراءة. الأسهم خطوط مضلّعة (نقاط) لا منحنيات، ليُقاس عليها سهمها
   ولتجري النقطة المتنقّلة بحساب نقيّ لا يعتمد على DOM. */

export const BOX = { width: 184, height: 108 } as const;
const PAD = 14;
const GAP_X = 64;
const GAP_Y = 64;
const FAN_GAP = 168;
const FAN_ROW_GAP = 28;
const TREE_GAP_Y = 56;
const ARROW_GAP = 4;
const MIN_GAP = 24;

export type Point = { x: number; y: number };
export type DiagramBox = Point & { id: string; width: number; height: number };
export type DiagramRoute = {
  from: string;
  to: string;
  label?: string;
  /** The line, ending at the arrow's tip. */
  points: Point[];
  /** The arrow head's triangle. */
  head: [Point, Point, Point];
  labelAt: Point;
};
export type DiagramLayout = { width: number; height: number; boxes: DiagramBox[]; routes: DiagramRoute[] };

const center = (box: DiagramBox): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const box = (id: string, x: number, y: number): DiagramBox => ({ id, x, y, ...BOX });

/** A node and the edge to it are drawn in the order of the nodes. */
export const edgeKey = (from: string, to: string) => `${from}>${to}`;

type Placement = { boxes: DiagramBox[]; routes: Map<string, Point[]> };
type Edge = Pick<DiagramEdge, "from" | "to">;

function row(nodes: readonly DiagramNode[], edges: Edge[]): Placement {
  const perLine = nodes.length <= 5 ? nodes.length : Math.ceil(nodes.length / 2);
  const boxes = nodes.map(({ id }, index) =>
    box(id, (index % perLine) * (BOX.width + GAP_X), Math.floor(index / perLine) * (BOX.height + GAP_Y)));
  const routes = new Map<string, Point[]>();
  for (const { from, to } of edges) {
    const a = boxes.find(({ id }) => id === from)!;
    const b = boxes.find(({ id }) => id === to)!;
    routes.set(edgeKey(from, to), a.y === b.y
      ? [{ x: a.x + a.width, y: center(a).y }, { x: b.x, y: center(b).y }]
      : elbowDown(a, b));
  }
  return { boxes, routes };
}

/** From the bottom of `a` down into the gap, across, and down into the top of `b`. */
function elbowDown(a: DiagramBox, b: DiagramBox): Point[] {
  const gap = (a.y + a.height + b.y) / 2;
  return [
    { x: center(a).x, y: a.y + a.height }, { x: center(a).x, y: gap },
    { x: center(b).x, y: gap }, { x: center(b).x, y: b.y },
  ];
}

function fan(nodes: readonly DiagramNode[], edges: Edge[]): Placement {
  const spokes = nodes.slice(1);
  const column = spokes.length * BOX.height + Math.max(0, spokes.length - 1) * FAN_ROW_GAP;
  const hub = box(nodes[0]!.id, 0, (Math.max(column, BOX.height) - BOX.height) / 2);
  const boxes = [hub, ...spokes.map(({ id }, index) =>
    box(id, BOX.width + FAN_GAP, index * (BOX.height + FAN_ROW_GAP)))];
  const routes = new Map<string, Point[]>();
  for (const { from, to } of edges) {
    const target = boxes.find(({ id }) => id === to)!;
    const start = { x: hub.x + hub.width, y: center(hub).y };
    const end = { x: target.x, y: center(target).y };
    const bend = (start.x + end.x) / 2;
    routes.set(edgeKey(from, to), start.y === end.y ? [start, end]
      : [start, { x: bend, y: start.y }, { x: bend, y: end.y }, end]);
  }
  return { boxes, routes };
}

function tree(nodes: readonly DiagramNode[], edges: Edge[]): Placement {
  const children = new Map<string, string[]>();
  const hasParent = new Set<string>();
  for (const { from, to } of edges) {
    children.set(from, [...(children.get(from) ?? []), to]);
    hasParent.add(to);
  }
  const place = new Map<string, Point>();
  let slot = 0;
  const visit = (id: string, depth: number): void => {
    const below = children.get(id) ?? [];
    below.forEach((child) => visit(child, depth + 1));
    const x = below.length === 0
      ? slot++ * (BOX.width + GAP_X)
      : (place.get(below[0]!)!.x + place.get(below.at(-1)!)!.x) / 2;
    place.set(id, { x, y: depth * (BOX.height + TREE_GAP_Y) });
  };
  nodes.filter(({ id }) => !hasParent.has(id)).forEach(({ id }) => visit(id, 0));
  const boxes = nodes.map(({ id }) => box(id, place.get(id)!.x, place.get(id)!.y));
  const routes = new Map<string, Point[]>();
  for (const { from, to } of edges) {
    const a = boxes.find(({ id }) => id === from)!;
    const b = boxes.find(({ id }) => id === to)!;
    routes.set(edgeKey(from, to), center(a).x === center(b).x
      ? [{ x: center(a).x, y: a.y + a.height }, { x: center(b).x, y: b.y }]
      : elbowDown(a, b));
  }
  return { boxes, routes };
}

const apart = (a: DiagramBox, b: DiagramBox, gap: number) =>
  a.x + a.width + gap <= b.x || b.x + b.width + gap <= a.x || a.y + a.height + gap <= b.y || b.y + b.height + gap <= a.y;

function ring(nodes: readonly DiagramNode[], edges: Edge[]): Placement {
  const count = nodes.length;
  const ringAt = (grow: number) => {
    const rx = Math.max(BOX.width * 1.3, 0) * grow;
    const ry = Math.max(BOX.height * 1.1, 0) * grow;
    const at = (index: number) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * index) / count;
      return { x: rx * Math.cos(angle), y: ry * Math.sin(angle) };
    };
    return { rx, ry, at, boxes: nodes.map(({ id }, index) => {
      const { x, y } = at(index);
      return box(id, x - BOX.width / 2, y - BOX.height / 2);
    }) };
  };
  let grow = 1;
  let placed = ringAt(grow);
  while (grow < 8 && !placed.boxes.every((one, i) => placed.boxes.slice(i + 1).every((other) => apart(one, other, MIN_GAP * 2)))) {
    grow += 0.05;
    placed = ringAt(grow);
  }
  const { rx, ry, boxes } = placed;
  const routes = new Map<string, Point[]>();
  for (const { from, to } of edges) {
    const fromIndex = nodes.findIndex(({ id }) => id === from);
    const a = boxes[fromIndex]!;
    const b = boxes.find(({ id }) => id === to)!;
    const start = (-Math.PI / 2) + (2 * Math.PI * fromIndex) / count;
    const sweep = (2 * Math.PI) / count;
    const outside = (point: Point) => ![a, b].some((one) => inside(one, point, ARROW_GAP + 2));
    const arc = Array.from({ length: 33 }, (_, step) => {
      const angle = start + (sweep * step) / 32;
      return { x: rx * Math.cos(angle), y: ry * Math.sin(angle) };
    });
    const free = arc.filter(outside);
    routes.set(edgeKey(from, to), free.length >= 2 ? free : [center(a), center(b)].filter(outside));
  }
  return { boxes, routes };
}

function inside(one: DiagramBox, point: Point, margin: number): boolean {
  return point.x > one.x - margin && point.x < one.x + one.width + margin
    && point.y > one.y - margin && point.y < one.y + one.height + margin;
}

const placements = { row, fan, tree, cycle: ring };

/** The Stage's own measure of a polyline, used to put things along it. */
export function pointAt(points: readonly Point[], fraction: number): Point {
  const lengths = points.slice(1).map((point, index) => Math.hypot(point.x - points[index]!.x, point.y - points[index]!.y));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let remaining = Math.min(1, Math.max(0, fraction)) * total;
  for (const [index, length] of lengths.entries()) {
    if (remaining <= length || index === lengths.length - 1) {
      const t = length === 0 ? 0 : Math.min(1, remaining / length);
      const from = points[index]!;
      const to = points[index + 1]!;
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    }
    remaining -= length;
  }
  return points[0]!;
}

function arrowHead(points: readonly Point[]): DiagramRoute["head"] {
  const tip = points.at(-1)!;
  const before = points.at(-2) ?? tip;
  const length = Math.hypot(tip.x - before.x, tip.y - before.y) || 1;
  const dx = (tip.x - before.x) / length;
  const dy = (tip.y - before.y) / length;
  const size = 11;
  const wing = 5;
  return [
    tip,
    { x: tip.x - dx * size - dy * wing, y: tip.y - dy * size + dx * wing },
    { x: tip.x - dx * size + dy * wing, y: tip.y - dy * size - dx * wing },
  ];
}

/** Trim the line so it stops just short of a box that is not a straight edge-to-edge hop. */
function leaveRoom(points: Point[]): Point[] {
  const tip = points.at(-1)!;
  const before = points.at(-2);
  if (!before) return points;
  const length = Math.hypot(tip.x - before.x, tip.y - before.y);
  if (length <= ARROW_GAP * 2) return points;
  const t = (length - ARROW_GAP) / length;
  return [...points.slice(0, -1), { x: before.x + (tip.x - before.x) * t, y: before.y + (tip.y - before.y) * t }];
}

/**
 * Where each box and arrow of the diagram goes, in the grid's own units, with the size of the
 * grid. `rtl` mirrors it, so the first node is on the right.
 */
export function diagramLayout(props: DiagramProps, rtl: boolean): DiagramLayout {
  const edges = diagramEdges(props);
  const { boxes, routes } = placements[props.layout](props.nodes, edges);
  const everyPoint = [...routes.values()].flat();
  const xs = [...boxes.flatMap(({ x, width }) => [x, x + width]), ...everyPoint.map(({ x }) => x)];
  const ys = [...boxes.flatMap(({ y, height }) => [y, y + height]), ...everyPoint.map(({ y }) => y)];
  const left = Math.min(...xs) - PAD;
  const top = Math.min(...ys) - PAD;
  const width = Math.max(...xs) - left + PAD;
  const height = Math.max(...ys) - top + PAD;
  const flip = (x: number) => (rtl ? width - x : x);
  const place = ({ x, y }: Point): Point => ({ x: flip(x - left), y: y - top });
  return {
    width,
    height,
    boxes: boxes.map((one) => {
      const x = flip(one.x - left + (rtl ? one.width : 0));
      return { ...one, x, y: one.y - top };
    }),
    routes: edges.map(({ from, to, label }) => {
      const points = leaveRoom((routes.get(edgeKey(from, to)) ?? []).map(place));
      return { from, to, ...(label === undefined ? {} : { label }), points, head: arrowHead(points), labelAt: pointAt(points, 0.5) };
    }),
  };
}

/** Seconds, from the start of a `create`, at which each node and each edge begins to draw. */
export function diagramTimeline(props: DiagramProps, step = 0.4): { nodes: Map<string, number>; edges: Map<string, number> } {
  const nodes = new Map(props.nodes.map(({ id }, index) => [id, index * step]));
  const edges = new Map<string, number>();
  const last = (props.nodes.length - 1) * step;
  for (const { from, to } of diagramEdges(props)) {
    const arrives = nodes.get(to)!;
    edges.set(edgeKey(from, to), arrives > nodes.get(from)! ? arrives - step / 2 : last + step);
  }
  return { nodes, edges };
}
