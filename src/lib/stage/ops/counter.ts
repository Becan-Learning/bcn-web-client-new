/* VENDORED COPY. Do not edit here.
   Source: Becan-Learning/bcn-lk-agent-new, scene-engine/src/ops/counter.ts
   Commit: 9b2aad01013317c6d41906c720ea2974c18fd4ef (base of the issue #23 working tree)
   CONTRACT_VERSION: 5 (docs/contract.md in the agent repo)
   Re-vendor by copying op.ts, scene-state.ts and ops/*.ts as they are, dropping the ".js" suffix on
   their relative imports, together with scene-engine/fixtures/*.jsonl, and update this header. */
/**
 * The `counter` kind for the `board` and `notes` regions: a big number with a short label and an
 * optional unit, and the `setValue` change that makes the number count to a new value.
 *
 * Vendored into the web client next to `op.ts`. Keep it free of imports other than zod and
 * `./text.js`, and use only the zod API that exists in both zod 3.25 and zod 4.
 */
import { z } from "zod";
import { richTextProblem } from "./text";

/** Large enough for any amount a Chapter writes, small enough that every digit is exact. */
export const MAX_COUNTER_MAGNITUDE = 1e15;

const markup = { message: "unclosed or empty $...$ (write \\$ for a literal dollar sign)" };
const rich = (max: number) => z.string().min(1).max(max).refine((value) => richTextProblem(value) === null, markup);
const value = z.number().min(-MAX_COUNTER_MAGNITUDE).max(MAX_COUNTER_MAGNITUDE);

export const CounterPropsSchema = z
  .object({
    /** What the number is: a short rich-text label. */
    label: rich(40),
    value,
    /** Shown next to the number, such as a currency or a unit of measure. */
    unit: rich(20).optional(),
  })
  .strict();
export type CounterProps = z.infer<typeof CounterPropsSchema>;

export const SetValueChangeSchema = z.object({ setValue: value }).strict();
export type SetValueChange = z.infer<typeof SetValueChangeSchema>;

/**
 * The text a counter shows for `value`: Western digits, thousands separated by commas, up to two
 * decimals, keeping only the decimals the value really has (`40000` is `40,000`, `12.5` is `12.5`).
 */
export function formatCounter(amount: number): string {
  const [whole = "0", decimals = ""] = Math.abs(amount).toFixed(2).split(".");
  const fraction = decimals.replace(/0+$/, "");
  const text = `${whole.replace(/\B(?=([0-9]{3})+(?![0-9]))/g, ",")}${fraction === "" ? "" : `.${fraction}`}`;
  return amount < 0 && text !== "0" ? `-${text}` : text;
}

/** What the fold keeps so a batched render can still count from the earlier value. */
export interface CounterState {
  props: CounterProps;
  previousValue?: number;
}

/** Apply a validated change. */
export function updateCounter<T extends CounterState>(counter: T, change: SetValueChange): T {
  return { ...counter, previousValue: counter.props.value, props: { ...counter.props, value: change.setValue } };
}
