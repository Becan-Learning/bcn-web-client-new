import { describe, expect, it } from "vitest";
import { fitShapeLabel, LABEL_SIZE } from "./shape-label";

const box = (width: number, height: number, x = 100, y = 50) => ({ x, y, width, height });

describe("the label of a shape", () => {
  it("is centred in the shape, inside its padding, at a size that fits the box", () => {
    const view = fitShapeLabel("2,000 @ 20", box(156, 82))!;
    expect(view.text).toBe("2,000 @ 20");
    expect(view.size).toBeLessThanOrEqual(LABEL_SIZE.max);
    expect(view.size).toBeGreaterThanOrEqual(LABEL_SIZE.min);
    expect(view.x).toBeGreaterThan(100);
    expect(view.y).toBeGreaterThan(50);
    expect(view.x + view.width).toBeLessThan(100 + 156);
    expect(view.y + view.height).toBeLessThan(50 + 82);
    expect(view.x + view.width / 2).toBeCloseTo(100 + 156 / 2);
    expect(view.y + view.height / 2).toBeCloseTo(50 + 82 / 2);
  });

  it("is sized to the width of the box: a narrower shape gets a smaller label, never above the largest size", () => {
    const wide = fitShapeLabel("2,000 @ 20", box(400, 200))!;
    const narrow = fitShapeLabel("2,000 @ 20", box(90, 200))!;
    const narrower = fitShapeLabel("2,000 @ 20", box(80, 200))!;
    expect(wide.size).toBe(LABEL_SIZE.max);
    expect(narrow.size).toBeLessThan(wide.size);
    expect(narrower.size).toBeLessThan(narrow.size);
    expect(narrow.text).toBe("2,000 @ 20");
  });

  it("is sized to the height of the box too", () => {
    const short = fitShapeLabel("دفعة", box(300, 24))!;
    expect(short.size).toBeLessThan(LABEL_SIZE.max);
    expect(short.height).toBeLessThanOrEqual(24);
  });

  it("is cut with an ellipsis, at the smallest readable size, when the box is too narrow", () => {
    const view = fitShapeLabel("2,000 units @ 20 each", box(60, 60))!;
    expect(view.size).toBe(LABEL_SIZE.min);
    expect(view.text.endsWith("…")).toBe(true);
    expect(view.text.length).toBeLessThan("2,000 units @ 20 each".length);
    // What is left still fits the width at the smallest size.
    expect((view.text.length * LABEL_SIZE.min * 0.56)).toBeLessThanOrEqual(view.width);
  });

  it("keeps a label with math whole and leaves cutting it to the browser", () => {
    const view = fitShapeLabel("$x^2 + 2x + 1$", box(40, 60))!;
    expect(view.text).toBe("$x^2 + 2x + 1$");
    expect(view.size).toBe(LABEL_SIZE.min);
  });

  it("is dropped when the box leaves no room for even one readable line", () => {
    expect(fitShapeLabel("دفعة", box(10, 60))).toBeNull();
    expect(fitShapeLabel("دفعة", box(200, 12))).toBeNull();
    expect(fitShapeLabel("دفعة", box(0, 0))).toBeNull();
  });
});
