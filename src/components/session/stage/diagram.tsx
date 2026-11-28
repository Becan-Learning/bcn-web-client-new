"use client";

import { animate, motion, useMotionValue } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useState } from "react";
import { SECONDS, travelEdge } from "@/lib/stage/animation";
import {
  diagramLayout, diagramTimeline, edgeKey, pointAt,
  type DiagramBox, type DiagramRoute, type Point,
} from "@/lib/stage/diagram-layout";
import type { DiagramNode } from "@/lib/stage/ops/diagram";
import { westernDigits } from "@/lib/stage/rich-text";
import type { StageElement } from "@/lib/stage/stage";
import { IconGlyph } from "../board/icon";
import { useStageMotion, useStageScene } from "./motion-context";
import { PartEmphasis } from "./part-emphasis";
import { RichText } from "./rich-text";

/* المخطط: صناديق وأسهم في شبكة مجرّدة (`diagram-layout.ts`) يكبّرها الـSVG لتناسب موضعها.
   الألوان توكنات فقط: لوح بخلفية panel وحدّ line ونص ink، والسهم ink-2، والنقطة المتنقّلة بدور accent.
   `create` يرسم الصناديق والأسهم بالترتيب؛ `addNode` ينبثق الصندوق ويُرسم سهمه وتنزلق البقية إلى أماكنها؛
   `travel` تجري نقطة على السهم مرة. مع «تقليل الحركة» كل ذلك يقفز إلى حالته الأخيرة، و`travel`
   تُبرز العقدة الهدف بدل أن تتحرّك نقطة. */

type DiagramElement = Extract<StageElement, { kind: "diagram" }>;

const ink2 = "var(--bcn-ink-2)";
const warmth = "var(--bcn-warmth)";
const still = { duration: 0 };
const slide = { duration: SECONDS.move, ease: "easeOut" } as const;
/** How far the grid may be scaled up: a lone box should not fill the Stage. */
const MAX_SCALE = 1.35;
/** The scale below which a wide grid scrolls rather than shrinking its text further. */
const MIN_SCALE = 0.7;

export function StageDiagram({ element }: { element: DiagramElement }) {
  const { id, props, enter, meaning } = element;
  const { reduced, rtl } = useStageMotion();
  const { cue, restored } = useStageScene();
  const t = useTranslations("Demo.stage.diagram");
  const layout = useMemo(() => diagramLayout(props, rtl), [props, rtl]);
  const timeline = useMemo(() => diagramTimeline(props), [props]);
  const [firstNodes] = useState(() => new Set(props.nodes.map(({ id }) => id)));
  const draw = !reduced && !restored.has(id) && enter === "create";
  const travel = travelEdge(cue, id);
  const route = travel ? layout.routes.find(({ from, to }) => from === travel[0] && to === travel[1]) : undefined;
  const desc = useId();
  const labelOf = new Map(props.nodes.map(({ id, label }) => [id, westernDigits(label)]));

  return (
    <div tabIndex={0}
      className="max-w-full overflow-x-auto rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
      <svg role="img" aria-label={westernDigits(meaning)} aria-describedby={desc} data-diagram-layout={props.layout}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="mx-auto block h-auto max-h-[32rem] w-full text-ink"
        style={{ minInlineSize: layout.width * MIN_SCALE, maxInlineSize: layout.width * MAX_SCALE }}>
        <desc id={desc}>{[
          props.nodes.map(({ label, sub }) => westernDigits(sub ? `${label} (${sub})` : label)).join("، "),
          ...layout.routes.map(({ from, to }) => t("edge", { from: labelOf.get(from)!, to: labelOf.get(to)! })),
        ].join(". ")}</desc>
        {layout.routes.map((one) => {
          const key = edgeKey(one.from, one.to);
          const late = !firstNodes.has(one.to);
          const delay = draw ? (timeline.edges.get(key) ?? 0) : late ? 0.15 : 0;
          return <Arrow key={key} route={one} reduced={reduced} drawn={(draw || late) && !reduced} delay={delay}
            fresh={late || !firstNodes.has(one.from)} />;
        })}
        {layout.boxes.map((box) => {
          const node = props.nodes.find(({ id }) => id === box.id)!;
          const late = !firstNodes.has(box.id);
          return <Box key={box.id} elementId={id} node={node} box={box} reduced={reduced}
            delay={draw && !late ? (timeline.nodes.get(box.id) ?? 0) : 0}
            pops={!reduced && (draw || late)}
            arrived={reduced && travel?.[1] === box.id} />;
        })}
        {!reduced && route ? <TravelDot key={cue!.op} points={route.points} /> : null}
      </svg>
    </div>
  );
}

function Arrow({ route, reduced, drawn, delay, fresh }: {
  route: DiagramRoute;
  reduced: boolean;
  drawn: boolean;
  delay: number;
  fresh: boolean;
}) {
  const d = route.points.map(({ x, y }, index) => `${index === 0 ? "M" : "L"} ${x} ${y}`).join(" ");
  const head = `${route.head.map(({ x, y }, index) => `${index === 0 ? "M" : "L"} ${x} ${y}`).join(" ")} Z`;
  const line = { d, fill: "none", stroke: ink2, strokeWidth: 2, strokeLinejoin: "round", strokeLinecap: "round" } as const;
  const headLook = { fill: ink2, stroke: ink2, strokeWidth: 1, strokeLinejoin: "round" } as const;
  const transition = reduced ? still : { ...slide, delay: 0 };
  return (
    <g data-diagram-edge={`${route.from}>${route.to}`}>
      {reduced ? <path {...line} /> : (
        <motion.path {...line} data-diagram-line=""
          initial={drawn ? { d, pathLength: 0 } : false}
          animate={{ d, pathLength: 1 }}
          transition={{ ...transition, pathLength: { duration: SECONDS.draw, ease: "easeInOut", delay } }} />
      )}
      {reduced ? <path {...headLook} d={head} /> : (
        <motion.path {...headLook} data-diagram-head=""
          initial={drawn ? { d: head, opacity: 0 } : false}
          animate={{ d: head, opacity: 1 }}
          transition={{ ...transition, opacity: { duration: SECONDS.enter / 2, delay: delay + (fresh ? SECONDS.draw * 0.8 : 0) } }} />
      )}
      {route.label ? (
        <foreignObject x={route.labelAt.x - 60} y={route.labelAt.y - 13} width={120} height={26}>
          <div className="flex h-full items-center justify-center">
            <span className="rounded-sm bg-ground px-1.5 text-xs leading-base text-ink-2"><RichText text={route.label} /></span>
          </div>
        </foreignObject>
      ) : null}
    </g>
  );
}

function Box({ elementId, node, box, reduced, delay, pops, arrived }: {
  elementId: string;
  node: DiagramNode;
  box: DiagramBox;
  reduced: boolean;
  delay: number;
  pops: boolean;
  arrived: boolean;
}) {
  const { x, y, width, height } = box;
  const body = (
    <g data-diagram-node={node.id}>
      <rect width={width} height={height} rx={14} strokeWidth={1.5} className="fill-panel stroke-line" />
      <PartEmphasis id={elementId} part={{ node: node.id }} reduced={reduced}>
        <rect width={width} height={height} rx={14} fill="none" stroke={warmth} strokeWidth={4} />
      </PartEmphasis>
      {arrived ? <rect data-diagram-arrived="" width={width} height={height} rx={14} fill="none" stroke={warmth} strokeWidth={4} /> : null}
      <foreignObject width={width} height={height}>
        <div className="flex h-full flex-col items-center justify-center gap-1 overflow-hidden px-3 text-center text-ink">
          {node.icon ? (
            <span data-diagram-icon={node.icon} className="flex shrink-0 items-center justify-center text-ink">
              <IconGlyph icon={node.icon} />
            </span>
          ) : null}
          <p className="text-sm font-semibold leading-snug [overflow-wrap:anywhere]"><RichText text={node.label} /></p>
          {node.sub ? <p className="text-xs leading-snug text-ink-2 [overflow-wrap:anywhere]"><RichText text={node.sub} /></p> : null}
        </div>
      </foreignObject>
    </g>
  );
  if (reduced) return <g transform={`translate(${x} ${y})`}>{body}</g>;
  return (
    <motion.g initial={false} animate={{ x, y }} transition={slide}>
      <motion.g
        initial={pops ? { opacity: 0, scale: 0.6 } : false}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: SECONDS.enter, ease: "easeOut", delay }}
        style={{ transformOrigin: `${width / 2}px ${height / 2}px` }}>
        {body}
      </motion.g>
    </motion.g>
  );
}

/** The marker `travel` runs along one arrow, once. It follows the arrow's own points, with no DOM measuring. */
function TravelDot({ points }: { points: Point[] }) {
  const [route] = useState(points);
  const x = useMotionValue(route[0]!.x);
  const y = useMotionValue(route[0]!.y);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const controls = animate(0, 1, {
      duration: SECONDS.travel,
      ease: "easeInOut",
      onUpdate: (progress) => {
        const at = pointAt(route, progress);
        x.set(at.x);
        y.set(at.y);
      },
      onComplete: () => setDone(true),
    });
    return () => controls.stop();
  }, [route, x, y]);
  return done ? null : (
    <motion.circle data-diagram-travel="" cx={x} cy={y} r={7} fill="currentColor" className="text-aubergine-soft"
      stroke="var(--bcn-ground)" strokeWidth={2} pointerEvents="none" />
  );
}
