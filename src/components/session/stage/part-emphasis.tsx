"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { holdsEmphasis, pulseKey, SECONDS } from "@/lib/stage/animation";
import { samePart, type Part } from "@/lib/stage/op";
import { useStageScene } from "./motion-context";

/* علامة جزء من عنصر (فئة في رسم، عقدة في مخطط): تُرسم ما دام الجزء مُبرَزًا بـhighlight أو
   آخر ما أُشير إليه بـindicate مع «تقليل الحركة»، وتنبض مرة حين تصل إشارة indicate جديدة. */

const still = { duration: 0 };

export function PartEmphasis({ id, part, reduced, children }: {
  id: string;
  part: Part;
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
