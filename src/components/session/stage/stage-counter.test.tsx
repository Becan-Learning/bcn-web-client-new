// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it } from "vitest";
import ar from "../../../../messages/ar.json";
import { foldOps, type StageState } from "@/lib/stage/stage";
import { StageMotionProvider } from "./motion-context";
import { Stage } from "./stage";

const anchor = { speech: "sp_1", char: 0 };
const counter = (extra = {}, props = {}) => ({
  op: "add", id: "balance", kind: "counter", region: "notes", layer: "scene", meaning: "قيمة المخزون الحالية", anchor,
  props: { label: "قيمة الرصيد", value: 40000, unit: "ريال", ...props }, ...extra,
});
const setValue = (value: number, id = "set") => ({ op: "update", id, target: "balance", change: { setValue: value }, anchor });

beforeEach(() => {
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

function stage(state: StageState, reduced = true) {
  return (
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="UTC">
      <StageMotionProvider reduced={reduced} rtl>
        <Stage state={state} />
      </StageMotionProvider>
    </NextIntlClientProvider>
  );
}

const number = (root: ParentNode) => root.querySelector("[data-counter-value]")!;
const read = (root: ParentNode) => Number(number(root).textContent!.replaceAll(",", ""));
const counting = (root: ParentNode) => root.querySelector("[data-counter]")!.hasAttribute("data-counting");

it("shows the label, a big grouped number and the unit, in the notes by default", () => {
  const { container, getByRole } = render(stage(foldOps([counter()])));
  const item = container.querySelector('[data-element-id="balance"]')!;
  expect(item.closest('[data-region="notes"]')).not.toBeNull();
  expect(item.getAttribute("data-kind")).toBe("counter");
  expect(number(item).textContent).toBe("40,000");
  expect(number(item).closest("[dir=ltr]")).not.toBeNull();
  expect(item.querySelector("[data-counter-label]")!.textContent).toBe("قيمة الرصيد");
  expect(item.querySelector("[data-counter-label]")!.className).toContain("text-ink-2");
  expect(item.querySelector("[data-counter-unit]")!.textContent).toBe("ريال");
  expect(number(item).className).toContain("text-ink");
  expect(number(item).className).toMatch(/text-(3xl|4xl|5xl)/);
  expect(getByRole("img", { name: "قيمة الرصيد: 40,000 ريال" })).toBeTruthy();
});

it("puts a board counter in the board, shows decimals the value has, and omits the unit when there is none", () => {
  const { container } = render(stage(foldOps([counter({ region: "board" }, { value: 1234.5, unit: undefined })])));
  expect(container.querySelector('[data-element-id="balance"]')!.closest('[data-region="board"]')).not.toBeNull();
  expect(number(container).textContent).toBe("1,234.5");
  expect(container.querySelector("[data-counter-unit]")).toBeNull();
});

it("writes a negative value with its sign, left to right", () => {
  const { container } = render(stage(foldOps([counter({}, { value: -1500.25 })])));
  expect(number(container).textContent).toBe("-1,500.25");
});

it("counts from the old value to the new one, takes the accent role while it counts, and settles on the exact value", async () => {
  const state = foldOps([counter()]);
  const { container, rerender } = render(stage(state, false));
  expect(read(container)).toBe(40000);
  expect(counting(container)).toBe(false);

  rerender(stage(foldOps([setValue(115000)], state), false));
  expect(read(container)).toBe(40000);
  expect(counting(container)).toBe(true);
  expect(number(container).className).toContain("text-aubergine-soft");
  await waitFor(() => {
    expect(read(container)).toBeGreaterThan(40000);
    expect(read(container)).toBeLessThan(115000);
  });
  await waitFor(() => expect(number(container).textContent).toBe("115,000"));
  await waitFor(() => expect(counting(container)).toBe(false));
  expect(number(container).className).not.toContain("text-aubergine-soft");
  expect(number(container).className).toContain("text-ink");
});

it("counts down as well", async () => {
  const state = foldOps([counter({}, { value: 115000 })]);
  const { container, rerender } = render(stage(state, false));
  rerender(stage(foldOps([setValue(37500)], state), false));
  await waitFor(() => {
    expect(read(container)).toBeLessThan(115000);
    expect(read(container)).toBeGreaterThan(37500);
  });
  await waitFor(() => expect(number(container).textContent).toBe("37,500"));
});

it("never uses the live or error colours, even while counting", async () => {
  const state = foldOps([counter()]);
  const { container, rerender } = render(stage(state, false));
  rerender(stage(foldOps([setValue(115000)], state), false));
  expect(container.querySelector('[data-element-id="balance"]')!.outerHTML).not.toMatch(/live|error/);
});

it("jumps to the end value with reduced motion, never counting", () => {
  const state = foldOps([counter()]);
  const { container, rerender } = render(stage(state));
  rerender(stage(foldOps([setValue(115000)], state)));
  expect(number(container).textContent).toBe("115,000");
  expect(counting(container)).toBe(false);
  expect(number(container).className).not.toContain("text-aubergine-soft");
});

it("counts from the earlier value when the update arrives in the same batch as the counter", async () => {
  const { container } = render(stage(foldOps([counter(), setValue(115000)]), false));
  expect(read(container)).toBe(40000);
  await waitFor(() => expect(number(container).textContent).toBe("115,000"));
});

it("shows a restored counter as it was, without counting again, and counts the next update", async () => {
  const drawn = foldOps([counter(), setValue(115000)]);
  const { container, rerender } = render(stage(drawn, false));
  await waitFor(() => expect(number(container).textContent).toBe("115,000"));
  const aside = foldOps([{ op: "scene", id: "aside", action: "new", anchor }], drawn);
  rerender(stage(aside, false));
  const restored = foldOps([{ op: "scene", id: "back", action: "restore", anchor }], aside);
  rerender(stage(restored, false));
  expect(number(container).textContent).toBe("115,000");
  expect(counting(container)).toBe(false);

  rerender(stage(foldOps([setValue(37500, "next")], restored), false));
  expect(read(container)).toBe(115000);
  await waitFor(() => expect(number(container).textContent).toBe("37,500"));
});
