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
} as const;

export const WIDE_STAGE_QUERY = "(min-width: 80rem)";
