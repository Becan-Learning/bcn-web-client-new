import { westernDigits } from "./rich-text";

/* تسمية داخل شكل (rect أو circle): طيّ نقيّ يقرّر أين تقع وبأي حجم، بوحدات SVG لمنطقة الشكل.
   الحجم يُقاس على صندوق الشكل كما يُرسم (لا على الشاشة): اللوحة كلها تُكبَّر وتُصغَّر معًا
   بـviewBox، فتبقى التسمية داخل شكلها على أي شاشة وبعد أي move. إن لم يتّسع الصندوق للحدّ
   الأدنى المقروء تُقطع التسمية بنقاط (…)، وإن لم يتّسع لسطر واحد تُحذف. */

export type Box = { x: number; y: number; width: number; height: number };

/** The label's box (centred in the shape's), its font size, and the text to show. */
export type ShapeLabelView = Box & { size: number; text: string };

/** Font sizes in panel units: a phone shows the panel at about 1:1, a big screen larger. */
export const LABEL_SIZE = { max: 18, min: 10 } as const;
const PADDING = 4;
const LINE = 1.25;
const CHAR = 0.56;
const ELLIPSIS = "…";

/** The width the label needs on one line, in ems, without the `$` of its markup. */
function emWidth(text: string): number {
  return text.replaceAll("$", "").length * CHAR;
}

/**
 * Fit `label` (rich text) into `box`, the part of the shape that is on screen. Math (`$...$`)
 * is never cut here, because cutting inside TeX would break it: the browser clips it with an
 * ellipsis at the box.
 */
export function fitShapeLabel(label: string, box: Box): ShapeLabelView | null {
  const text = westernDigits(label);
  const width = box.width - 2 * PADDING;
  const height = box.height - 2 * PADDING;
  if (!(width > 0) || height < LABEL_SIZE.min * LINE) return null;

  const wanted = Math.min(LABEL_SIZE.max, height / LINE, width / emWidth(text));
  const size = Math.max(LABEL_SIZE.min, Math.floor(wanted * 10) / 10);
  const room = Math.floor(width / (size * CHAR));
  let shown = text;
  if (size === LABEL_SIZE.min && emWidth(text) * size > width && !text.includes("$")) {
    if (room < 1) return null;
    shown = room >= 2 ? `${[...text].slice(0, room - 1).join("").trimEnd()}${ELLIPSIS}` : ELLIPSIS;
  }
  const lineHeight = Math.min(height, size * LINE);
  return {
    x: box.x + box.width / 2 - width / 2,
    y: box.y + box.height / 2 - lineHeight / 2,
    width,
    height: lineHeight,
    size,
    text: shown,
  };
}
