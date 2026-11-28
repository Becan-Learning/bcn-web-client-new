/* توزيع مناطق المسرح الثلاث (figure · board · notes). Tailwind بالمتّجه الأول للجوال:
   390 مكدّسة، 768 عمودان، 1120 (xl = 70rem) كلها جنبًا إلى جنب. ودون 80rem تسبق عناصر
   السبورة العريضة المناطق كلها في صفوف تملأ العرض. من 80rem يشغل عمود الشكل والسبورة نحو الثلثين،
   وتعلوه الصفوف العريضة داخله، والملاحظات في العمود المجاور. المنطقة الفارغة لا تُرسم أصلًا،
   فالباقية تتقاسم العرض. الاتجاه لا يُكتب هنا: لغة المسار تقرّره. */

export const STAGE_LAYOUT = {
  /** Below 80rem, keep the existing figure and text columns. */
  root: "flex w-full min-w-0 flex-col gap-4 md:flex-row md:items-start min-[80rem]:items-stretch",
  figure: "min-w-0 md:flex-1",
  text: "flex min-w-0 flex-col gap-4 md:flex-1 xl:flex-[2] xl:flex-row xl:items-start min-[80rem]:contents",
  board: "min-w-0 xl:flex-1",
  notes: "min-w-0 xl:flex-1",
  /** At 80rem, figure and board share two units, or either takes both. Notes take one. */
  mainTogether: "min-[80rem]:flex-1",
  mainAlone: "min-[80rem]:flex-[2]",
  wideRoot: "grid w-full min-w-0 items-start gap-4 min-[80rem]:flex min-[80rem]:items-stretch",
  wideAllSlots: "md:grid-cols-2 md:grid-rows-[auto_auto_1fr] xl:grid-cols-3 xl:grid-rows-none",
  wideFigureAndText: "md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
  wideTextOnly: "xl:grid-cols-2",
  wideMain: "contents min-w-0 min-[80rem]:block min-[80rem]:flex-[2]",
  // Below 80rem, the fit wrappers also pass their children through to the grid.
  wideMainFit: "max-[80rem]:[&>div]:contents max-[80rem]:[&>div>div]:contents",
  wideBoard: "col-span-full w-full min-w-0",
  wideRow: "contents min-[80rem]:mt-4 min-[80rem]:flex min-[80rem]:items-start min-[80rem]:gap-4",
  wideFigureWithNotes: "md:row-span-2 xl:row-span-1",
} as const;

export const WIDE_STAGE_QUERY = "(min-width: 80rem)";
