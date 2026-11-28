/* VENDORED COPY. Do not edit here.
   Source: Becan-Learning/bcn-lk-agent-new, scene-engine/src/ops/diagram.ts
   Commit: ee506f1517d856069fa0d0495486f3a13845de6f (base of the issue #22 working tree)
   CONTRACT_VERSION: 5 (docs/contract.md in the agent repo)
   Re-vendor by copying op.ts, scene-state.ts and ops/*.ts as they are, dropping the ".js" suffix on
   their relative imports, together with scene-engine/fixtures/*.jsonl, and update this header. */
/** Diagram props, changes and animation parts shared by the Scene Engine and the Stage. */
import { z } from "zod";
import { richTextProblem } from "./text";

export const MAX_DIAGRAM_NODES = 12;

/** Where the Stage puts the boxes. The model never gives positions. */
export const DIAGRAM_LAYOUTS = ["row", "fan", "tree", "cycle"] as const;
export type DiagramLayout = (typeof DIAGRAM_LAYOUTS)[number];

/**
 * The icons a node may carry: names of the web client's board icon catalogue
 * (`BOARD_ICON_MAP`), about forty for business and process diagrams. The web client's tests check
 * that every name here exists in its catalogue. The engine drops an icon that is not on this list.
 */
export const DIAGRAM_ICONS = [
  "person", "people", "employee", "customer",
  "building", "shop", "factory", "warehouse",
  "truck", "truck_delivery", "box", "boxes", "package_open", "container",
  "cash", "coins", "wallet", "bank", "vault",
  "invoice", "receipt", "credit_card", "contract", "stamp", "ledger", "calculator", "spreadsheet",
  "briefcase", "cart", "calendar", "clock",
  "clipboard", "clipboard_list", "megaphone", "list_checks", "file_check", "file", "file_text",
  "handshake", "mail", "chart_bar", "trending_up", "scale_justice",
] as const;
export type DiagramIcon = (typeof DIAGRAM_ICONS)[number];

export function isDiagramIcon(name: unknown): name is DiagramIcon {
  return typeof name === "string" && (DIAGRAM_ICONS as readonly string[]).includes(name);
}

const markup = { message: "unclosed or empty $...$ (write \\$ for a literal dollar sign)" };
const label = z.string().min(1).max(40).refine((value) => richTextProblem(value) === null, markup);
const caption = z.string().min(1).max(60)
  .refine((value) => !value.includes("\n"), { message: "a caption is one line" })
  .refine((value) => richTextProblem(value) === null, markup);
// The same pattern as an element id (`op.ts`), which this file cannot import.
const nodeId = z.string().regex(/^[A-Za-z_][A-Za-z0-9_.:-]{0,63}$/);

const NodeSchema = z.object({
  id: nodeId,
  label,
  sub: caption.optional(),
  icon: z.enum(DIAGRAM_ICONS).optional(),
}).strict();
export type DiagramNode = z.infer<typeof NodeSchema>;

const EdgeSchema = z.object({ from: nodeId, to: nodeId, label: label.optional() }).strict();
export type DiagramEdge = z.infer<typeof EdgeSchema>;

const tooMany = `a diagram has at most ${MAX_DIAGRAM_NODES} nodes`;

const DiagramShapeSchema = z.object({
  layout: z.enum(DIAGRAM_LAYOUTS),
  nodes: z.array(NodeSchema).min(1, "a diagram needs at least one node").max(MAX_DIAGRAM_NODES, tooMany),
  edges: z.array(EdgeSchema).max(MAX_DIAGRAM_NODES).optional(),
}).strict();
export type DiagramProps = z.infer<typeof DiagramShapeSchema>;

/** Edges of `row`, `fan` and `cycle` follow from the node order; `tree` carries its own. */
export function diagramEdges({ layout, nodes, edges }: DiagramProps): DiagramEdge[] {
  if (layout === "tree") return edges ?? [];
  const link = (from: number, to: number) => ({ from: nodes[from]!.id, to: nodes[to]!.id });
  if (layout === "fan") return nodes.slice(1).map((_, index) => link(0, index + 1));
  const chain = nodes.slice(1).map((_, index) => link(index, index + 1));
  return layout === "cycle" && nodes.length > 1 ? [...chain, link(nodes.length - 1, 0)] : chain;
}

function hasUniqueIds(nodes: readonly DiagramNode[]): boolean {
  return new Set(nodes.map(({ id }) => id)).size === nodes.length;
}

function knowsEveryEdgeEnd({ nodes, edges }: DiagramProps): boolean {
  const ids = new Set(nodes.map(({ id }) => id));
  return (edges ?? []).every(({ from, to }) => ids.has(from) && ids.has(to));
}

/** A forest: no edge to itself, none repeated, one parent per node and no loop. */
function isForest({ edges }: DiagramProps): boolean {
  const parent = new Map<string, string>();
  for (const { from, to } of edges ?? []) {
    if (from === to || parent.has(to)) return false;
    parent.set(to, from);
  }
  for (const start of parent.keys()) {
    let at = start;
    for (let steps = 0; parent.has(at); steps++) {
      if (steps > parent.size) return false;
      at = parent.get(at)!;
    }
  }
  return true;
}

export const DiagramPropsSchema = DiagramShapeSchema
  .refine((diagram) => hasUniqueIds(diagram.nodes), { path: ["nodes"], message: "node ids must be unique" })
  .refine((diagram) => diagram.edges === undefined || diagram.layout === "tree", {
    path: ["edges"], message: "edges are given only for layout tree; the other layouts connect the nodes themselves",
  })
  .refine(knowsEveryEdgeEnd, { path: ["edges"], message: "an edge names a node that is not in the diagram" })
  .refine(isForest, {
    path: ["edges"], message: "tree edges join two different nodes once, give a node one parent and have no loop",
  });

export const AddNodeChangeSchema = z.object({
  addNode: z.object({ node: NodeSchema, from: nodeId.optional() }).strict(),
}).strict();
export type AddNodeChange = z.infer<typeof AddNodeChangeSchema>;

export const DiagramNodePartSchema = z.object({ node: nodeId }).strict();
export const DiagramEdgePartSchema = z.object({ edge: z.tuple([nodeId, nodeId]) }).strict();
export type DiagramPart = z.infer<typeof DiagramNodePartSchema> | z.infer<typeof DiagramEdgePartSchema>;

/** The node a new node follows when `from` is not given: the end of a row or ring, the hub of a fan. */
function defaultParent({ layout, nodes }: DiagramProps): string | undefined {
  if (layout === "tree") return undefined;
  return layout === "fan" ? nodes[0]!.id : nodes.at(-1)!.id;
}

export function checkDiagramPart(diagram: DiagramProps, part: DiagramPart): string | null {
  if ("node" in part)
    return diagram.nodes.some(({ id }) => id === part.node) ? null : `diagram node "${part.node}" does not exist`;
  const [from, to] = part.edge;
  return diagramEdges(diagram).some((edge) => edge.from === from && edge.to === to)
    ? null : `diagram has no edge from "${from}" to "${to}"`;
}

export function checkDiagramChange(diagram: DiagramProps, { addNode: { node, from } }: AddNodeChange): string | null {
  if (diagram.nodes.length >= MAX_DIAGRAM_NODES) return tooMany;
  if (diagram.nodes.some(({ id }) => id === node.id)) return `diagram already has a node "${node.id}"`;
  if (from === undefined) return null;
  if (!diagram.nodes.some(({ id }) => id === from)) return `diagram node "${from}" does not exist`;
  const parent = defaultParent(diagram);
  return parent === undefined || from === parent
    ? null : `in a ${diagram.layout} diagram the new node follows "${parent}": leave out from, or use "${parent}"`;
}

export function sameDiagramPart(a: DiagramPart, b: DiagramPart): boolean {
  if ("node" in a) return "node" in b && a.node === b.node;
  return "edge" in b && a.edge[0] === b.edge[0] && a.edge[1] === b.edge[1];
}

/** Apply a validated change. In a tree, `from` becomes the new node's parent. */
export function updateDiagram<T extends { props: DiagramProps }>(diagram: T, { addNode: { node, from } }: AddNodeChange): T {
  const { props } = diagram;
  const edges = props.layout === "tree" && from !== undefined ? [...(props.edges ?? []), { from, to: node.id }] : props.edges;
  return { ...diagram, props: { ...props, nodes: [...props.nodes, node], ...(edges === undefined ? {} : { edges }) } };
}
