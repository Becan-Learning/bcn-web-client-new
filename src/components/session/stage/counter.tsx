"use client";

import { useMemo, useState } from "react";
import { formatCounter } from "@/lib/stage/ops/counter";
import { westernDigits } from "@/lib/stage/rich-text";
import type { CounterElement } from "@/lib/stage/scene-state";
import { counterCount } from "@/lib/stage/table-number";
import { useStageMotion, useStageScene } from "./motion-context";
import { RichText } from "./rich-text";
import { CountingNumber } from "./table-cell-value";

/* العدّاد: رقم كبير بعنوان ووحدة. عند `setValue` يعدّ الرقم من القيمة المعروضة إلى الجديدة بالعدّاد
   نفسه الذي تستخدمه خلايا الجداول (`CountingNumber`)، وبتنسيق القيمة الجديدة. يأخذ دور `accent`
   أثناء العدّ فقط، ثم يعود إلى الحبر؛ ومع «تقليل الحركة» يقفز إلى القيمة الأخيرة. */

type Shown = {
  /** What the number reads when it is not counting. */
  text: string;
  /** What the count starts from. */
  from: string;
  /** Which change this is, so the same two values counted twice are two counts. */
  count: number;
};

export function StageCounter({ element }: { element: CounterElement }) {
  const { id, props: { label, value, unit }, previousValue } = element;
  const { reduced } = useStageMotion();
  const restored = useStageScene().restored.has(id);
  const text = formatCounter(value);
  const [shown, setShown] = useState<Shown>(() => ({
    text,
    // A counter that arrives with its update in the same batch counts from the earlier value, unless
    // it comes back with a restored Scene, which is shown as it was.
    from: reduced || restored || previousValue === undefined ? text : formatCounter(previousValue),
    count: 0,
  }));
  let current = shown;
  if (shown.text !== text || (reduced && shown.from !== text)) {
    current = { text, from: reduced ? text : shown.text, count: shown.count + 1 };
    setShown(current);
  }
  const [finished, setFinished] = useState(-1);
  const format = useMemo(() => counterCount(current.from, current.text), [current.from, current.text]);
  const counting = !reduced && format !== null && current.from !== current.text && finished !== current.count;
  const count = current.count;

  return (
    <div
      data-counter=""
      data-counting={counting ? "" : undefined}
      role="img"
      aria-label={`${westernDigits(label)}: ${text}${unit ? ` ${westernDigits(unit)}` : ""}`}
    >
      <p data-counter-label className="text-sm leading-base text-ink-2 min-[80rem]:text-base">
        <RichText text={label} />
      </p>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span
          data-counter-value
          dir="ltr"
          className={`text-4xl leading-tight font-bold tabular-nums [unicode-bidi:isolate] min-[80rem]:text-[length:calc(var(--text-4xl)*1.5)] ${
            counting ? "text-aubergine-soft" : "text-ink"
          }`}
        >
          {counting ? <CountingNumber key={count} format={format} onDone={() => setFinished(count)} /> : text}
        </span>
        {unit ? (
          <span data-counter-unit className="text-lg leading-base text-ink-2 min-[80rem]:text-[length:calc(var(--text-lg)*1.5)]">
            <RichText text={unit} />
          </span>
        ) : null}
      </p>
    </div>
  );
}
