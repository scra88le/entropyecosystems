import { describe, expect, it } from "vitest";
import { chainMessage, downstreamOf, isOff, nextLink, prevLink } from "./chain";

const names = [
  "Sustained gradient",
  "Dissipative structures",
  "Replicators appear",
  "Selection for power",
  "Matter must cycle",
  "Food webs and diversity",
  "Working at the limit",
];

describe("nextLink / prevLink", () => {
  it("step through links 1–7 and wrap round", () => {
    expect(nextLink(1, 7)).toBe(2);
    expect(nextLink(7, 7)).toBe(1);
    expect(prevLink(1, 7)).toBe(7);
    expect(prevLink(4, 7)).toBe(3);
  });

  it("visit every link exactly once in a full cycle", () => {
    const seen = new Set<number>();
    let l = 1;
    for (let i = 0; i < 7; i++) {
      seen.add(l);
      l = nextLink(l, 7);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(l).toBe(1);
  });
});

describe("downstreamOf", () => {
  it("lists every later link", () => {
    expect(downstreamOf(3, 7)).toEqual([4, 5, 6, 7]);
    expect(downstreamOf(1, 7)).toEqual([2, 3, 4, 5, 6, 7]);
  });

  it("is empty for the last link and when nothing is broken", () => {
    expect(downstreamOf(7, 7)).toEqual([]);
    expect(downstreamOf(null, 7)).toEqual([]);
  });
});

describe("isOff", () => {
  it("marks the broken link and everything downstream, nothing upstream", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((l) => isOff(l, 3))).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
      true,
    ]);
  });

  it("marks nothing when the chain is intact", () => {
    expect([1, 2, 3, 4, 5, 6, 7].some((l) => isOff(l, null))).toBe(false);
  });
});

describe("chainMessage", () => {
  it("describes the intact chain", () => {
    expect(chainMessage(null, names)).toMatch(/^All seven links intact/);
  });

  it("gives the range of downstream links and names each, in order, in lower case", () => {
    expect(chainMessage(5, names)).toBe(
      "Link 5 broken: links 6–7 lose their cause (food webs and diversity; working at the limit).",
    );
    expect(chainMessage(3, names)).toBe(
      "Link 3 broken: links 4–7 lose their cause (selection for power; matter must cycle; food webs and diversity; working at the limit).",
    );
  });

  it("uses the singular for one downstream link", () => {
    expect(chainMessage(6, names)).toBe(
      "Link 6 broken: link 7 loses its cause (working at the limit).",
    );
  });

  it("has its own message for the last link", () => {
    expect(chainMessage(7, names)).toMatch(/^Link 7 broken: the system still dissipates/);
  });

  it("rejects a link outside the chain", () => {
    expect(() => chainMessage(0, names)).toThrow(RangeError);
    expect(() => chainMessage(8, names)).toThrow(RangeError);
  });
});
