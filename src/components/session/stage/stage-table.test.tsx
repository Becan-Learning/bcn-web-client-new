// @vitest-environment jsdom
import { cleanup, render, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it } from "vitest";
import ar from "../../../../messages/ar.json";
import { foldOps, type StageState } from "@/lib/stage/stage";
import { StageMotionProvider } from "./motion-context";
import { Stage } from "./stage";

const anchor = { speech: "sp_1", char: 0 };
const table = {
  op: "add", id: "ledger", kind: "table", layer: "scene", region: "board", meaning: "دفتر المخزون", anchor,
  props: {
    columns: [
      { label: "التاريخ" },
      { label: "الكمية", group: "الوارد" },
      { label: "القيمة", group: "الوارد" },
      { label: "ملاحظة" },
      { label: "الضريبة", group: "الوارد" },
    ],
    rows: [["1/5", "2,000", "40,000", "1,000 @ 26\n500 @ 24.5", ""]],
  },
};
const axes = {
  op: "add", id: "ax", kind: "axes", region: "figure", layer: "scene", meaning: "المحاور", anchor,
  props: { xRange: [-2, 2], yRange: [-2, 2] },
};
const board = {
  op: "add", id: "title", kind: "text", region: "board", layer: "scene", meaning: "عنوان", anchor,
  props: { text: "دفتر المخزون" },
};

beforeEach(() => {
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

function stage(state: StageState, reduced = true, { fitHeight = false } = {}) {
  return (
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="UTC">
      <StageMotionProvider reduced={reduced} rtl>
        <Stage state={state} fitHeight={fitHeight} />
      </StageMotionProvider>
    </NextIntlClientProvider>
  );
}

it("merges adjacent group headers and leaves standalone columns spanning both header rows", () => {
  const { getByRole } = render(stage(foldOps([table])));
  const ledger = getByRole("table");
  const groups = within(ledger).getAllByRole("columnheader", { name: "الوارد" });
  expect(groups.map((group) => group.getAttribute("colspan"))).toEqual(["2", "1"]);
  expect(within(ledger).getByRole("columnheader", { name: "التاريخ" }).getAttribute("rowspan")).toBe("2");
  const balance = within(ledger).getByRole("cell", { name: /1,000 @ 26/ });
  expect(balance.textContent).toBe("1,000 @ 26\n500 @ 24.5");
  expect([...balance.querySelectorAll('[dir="ltr"]')].map((run) => run.textContent)).toEqual(["1,000 @ 26", "500 @ 24.5"]);
  expect(within(ledger).getByRole("cell", { name: "40,000" }).classList.contains("text-end")).toBe(true);
});

it("gives a wide table its own full-width row above the board and figure", () => {
  const { container, getByRole } = render(stage(foldOps([axes, board, { ...table, wide: true }])));
  const wide = getByRole("table").closest('[data-slot="wide-board"]');
  expect(wide).not.toBeNull();
  expect(wide!.classList.contains("w-full")).toBe(true);
  expect(wide!.nextElementSibling!.querySelector('[data-slot="board"]')).not.toBeNull();
  expect(wide!.nextElementSibling!.querySelector('[data-slot="figure"]')).not.toBeNull();
  expect(container.querySelector('[data-slot="board"] table')).toBeNull();
});

it("fits the wide table above the figure and board inside the main column at 80rem, with notes beside it", () => {
  const notes = { ...board, id: "note", kind: "note", region: "notes" };
  const { getByRole } = render(stage(foldOps([axes, board, { ...table, wide: true }, notes]), true, { fitHeight: true }));
  const wide = getByRole("table").closest('[data-slot="wide-board"]')!;
  const main = wide.closest('[data-slot="main"]')!;
  const row = wide.nextElementSibling!;

  expect(main.parentElement?.classList.contains("min-[80rem]:flex")).toBe(true);
  expect(main.classList.contains("min-[80rem]:flex-[2]")).toBe(true);
  expect(main.classList.contains("min-[80rem]:overflow-auto")).toBe(true);
  expect(wide.parentElement?.classList.contains("min-[80rem]:[transform:scale(var(--stage-region-scale,1))]")).toBe(true);
  expect(wide.classList.contains("w-full")).toBe(true);
  expect(row.classList.contains("min-[80rem]:flex")).toBe(true);
  expect([...row.children].map((slot) => slot.getAttribute("data-slot"))).toEqual(["figure", "board"]);
  expect(main.nextElementSibling?.getAttribute("data-slot")).toBe("notes");
  expect(main.nextElementSibling?.classList.contains("xl:flex-1")).toBe(true);
  expect(main.nextElementSibling?.querySelector('[data-element-id="note"]')).not.toBeNull();
});

const addRow = {
  op: "update", id: "append", target: "ledger", anchor,
  change: { addRow: ["5/5", "3,000", "75,000", "", ""] },
};
const setCell = {
  op: "update", id: "edit", target: "ledger", anchor,
  change: { setCell: { row: 1, col: 2, value: "115,000.50" } },
};

it("adds a row and shows the formatted end value immediately with reduced motion", () => {
  const drawn = foldOps([table]);
  const { rerender, getByRole, queryByRole } = render(stage(drawn));
  const appended = foldOps([addRow], drawn);
  rerender(stage(appended));
  expect(getByRole("cell", { name: "5/5" })).toBeTruthy();
  expect(getByRole("cell", { name: "75,000" })).toBeTruthy();

  rerender(stage(foldOps([setCell], appended)));
  expect(getByRole("cell", { name: "115,000.50" })).toBeTruthy();
  expect(queryByRole("cell", { name: "75,000" })).toBeNull();
});

it("counts through intermediate numbers in the new value's format", async () => {
  const appended = foldOps([table, addRow]);
  const { rerender, getByRole } = render(stage(appended, false));
  const cell = getByRole("cell", { name: "75,000" });
  rerender(stage(foldOps([setCell], appended), false));
  expect(cell.textContent).toBe("75,000.00");

  await waitFor(() => {
    const value = cell.textContent ?? "";
    expect(value).toMatch(/^[0-9]{2,3},[0-9]{3}\.[0-9]{2}$/);
    const number = Number(value.replace(/,/g, ""));
    expect(number).toBeGreaterThan(75000);
    expect(number).toBeLessThan(115000.5);
  });
  await waitFor(() => expect(cell.textContent).toBe("115,000.50"));
});

it("marks only the named data row or cell and restores persistent part highlights with its Scene", () => {
  const highlight = {
    op: "animate", id: "row-mark", target: "ledger", animation: "highlight", part: { row: 0 }, anchor,
  };
  const indicate = {
    op: "animate", id: "cell-pulse", target: "ledger", animation: "indicate", part: { row: 1, col: 2 }, anchor,
  };
  const drawn = foldOps([table, addRow, highlight, indicate]);
  const { rerender, container } = render(stage(drawn));
  const marked = () => [...container.querySelectorAll("[data-emphasis]")];
  expect(marked().map((el) => el.tagName)).toEqual(["TR", "TD"]);
  expect(marked()[0]!.textContent).toContain("1/5");
  expect(marked()[1]!.textContent).toBe("75,000");

  const aside = foldOps([{ op: "scene", action: "new", id: "put-aside", anchor }], drawn);
  const restored = foldOps([{ op: "scene", action: "restore", id: "restore", anchor }], aside);
  rerender(stage(restored));
  expect(marked().map((el) => el.tagName)).toEqual(["TR"]);
  rerender(stage(foldOps([{ ...highlight, id: "clear-row-mark", off: true }], restored)));
  expect(marked()).toEqual([]);
});

it("cross-fades a textual cell edit", async () => {
  const drawn = foldOps([table, addRow]);
  const edit = { ...setCell, change: { setCell: { row: 1, col: 0, value: "خمسة مايو" } } };
  const { rerender, getByRole } = render(stage(drawn, false));
  const cell = getByRole("cell", { name: "5/5" });
  rerender(stage(foldOps([edit], drawn), false));
  expect(cell.textContent).toContain("5/5");
  expect(cell.textContent).toContain("خمسة مايو");
  await waitFor(() => expect(cell.textContent).toBe("خمسة مايو"));
});

it("starts writing an appended row even when the table and append arrive in one render", async () => {
  const drawn = foldOps([table, addRow]);
  const { getByRole } = render(stage(drawn, false));
  const firstCell = getByRole("cell", { name: "5/5" });
  const thirdCell = getByRole("cell", { name: "75,000" });
  const reveal = (cell: HTMLElement) => (cell.firstElementChild as HTMLElement).style.clipPath;
  expect(reveal(firstCell)).toBe("inset(0 0 0 100%)");
  expect(reveal(thirdCell)).toBe("inset(0 0 0 100%)");
  await waitFor(() => expect(reveal(thirdCell)).toBe("inset(0 0 0 0)"));
});
