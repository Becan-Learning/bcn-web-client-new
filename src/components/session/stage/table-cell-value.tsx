"use client";

import { animate, motion, useMotionValue } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { tableCount } from "@/lib/stage/table-number";
import { RichText } from "./rich-text";

const fadeSeconds = 0.25;
const countSeconds = 0.65;

export function CountingNumber({ format, svg = false, onDone }: {
  format: (progress: number) => string;
  svg?: boolean;
  /** Called once when the count reaches its end (not when it is cut short). */
  onDone?: () => void;
}) {
  const text = useMotionValue(format(0));
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const controls = animate(0, 1, {
      duration: countSeconds,
      ease: "easeOut",
      onUpdate: (progress) => text.set(format(progress)),
      onComplete: () => done.current?.(),
    });
    return () => controls.stop();
  }, [format, text]);
  return svg ? <motion.tspan>{text}</motion.tspan>
    : <motion.span dir="ltr" className="[unicode-bidi:isolate]">{text}</motion.span>;
}

function CrossFade({ from, value }: { from: string; value: string }) {
  const [fading, setFading] = useState(true);
  if (!fading) return <RichText text={value} />;
  return (
    <span className="grid">
      <motion.span aria-hidden className="col-start-1 row-start-1" initial={{ opacity: 1 }} animate={{ opacity: 0 }}
        transition={{ duration: fadeSeconds }}>
        <RichText text={from} />
      </motion.span>
      <motion.span className="col-start-1 row-start-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        transition={{ duration: fadeSeconds }} onAnimationComplete={() => setFading(false)}>
        <RichText text={value} />
      </motion.span>
    </span>
  );
}

function CellTransition({ from, value }: { from: string; value: string }) {
  const [format] = useState(() => tableCount(from, value));
  return format ? <CountingNumber format={format} /> : <CrossFade from={from} value={value} />;
}

export function TableCellValue({ value, reduced, previous }: {
  value: string;
  reduced: boolean;
  previous?: string;
}) {
  const [edit, setEdit] = useState({ value, from: reduced ? value : previous ?? value });
  if (edit.value !== value || (reduced && edit.from !== value))
    setEdit({ value, from: reduced ? value : edit.value });
  if (reduced || edit.from === value) return <RichText text={value} />;
  return <CellTransition key={value} from={edit.from} value={value} />;
}
