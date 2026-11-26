import { describe, expect, it } from "vitest";
import { paginate, parsePage } from "./paginate";

const items = Array.from({ length: 23 }, (_, i) => i + 1);

describe("paginate", () => {
  it("returns 10 per page with a 1-based range", () => {
    const p = paginate(items, 2);
    expect(p.items).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(p).toMatchObject({ page: 2, totalPages: 3, total: 23, from: 11, to: 20 });
  });

  it("last page holds the remainder", () => {
    expect(paginate(items, 3)).toMatchObject({ items: [21, 22, 23], from: 21, to: 23 });
  });

  it("clamps out-of-range pages", () => {
    expect(paginate(items, 99).page).toBe(3);
    expect(paginate(items, 0).page).toBe(1);
  });

  it("handles an empty list", () => {
    expect(paginate([], 1)).toMatchObject({ items: [], page: 1, totalPages: 1, total: 0, from: 0, to: 0 });
  });
});

describe("parsePage", () => {
  it("accepts positive integers, otherwise 1", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("abc")).toBe(1);
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage(["2"])).toBe(1);
  });
});
