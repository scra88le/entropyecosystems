import { describe, expect, it } from "vitest";
import {
  FILTERS,
  PRINCIPLE_IDS,
  type Debates,
  type Principle,
  filterPrinciples,
  groupCites,
  selectionAfterFilter,
  validateDebates,
} from "./debates";

/** Test data with the schema of src/data/debates.json; placeholder text, not the real file. */
function principle(id: string, framing: "ecology" | "physics", chapters: number[]): Principle {
  const block = (what: string) => ({
    text: `Placeholder ${what} for ${id}.`,
    cite: [{ source: "srcA", at: "§1" }],
  });
  return {
    id,
    name: `Name of ${id}`,
    framing,
    proponents: "Placeholder proponents",
    claim: block("claim"),
    evidence: block("evidence"),
    objection: block("objection"),
    fits: block("fits"),
    chapters,
  };
}

function fixture(): Debates {
  return {
    principles: [
      principle("max-exergy-storage", "ecology", [5, 7]),
      principle("max-exergy-degradation", "ecology", [2, 7]),
      principle("max-entropy-production", "physics", [2, 6]),
      principle("min-dissipation", "physics", [3, 7]),
      principle("max-power", "physics", [3, 6]),
      principle("ascendency", "ecology", [5]),
    ],
  };
}

const known = new Set(["srcA", "srcB"]);
const hasSource = (k: string) => known.has(k);

describe("debates: constants", () => {
  it("lists the six principles named in CLAUDE.md, and three filters", () => {
    expect(PRINCIPLE_IDS).toEqual([
      "max-exergy-storage",
      "max-exergy-degradation",
      "max-entropy-production",
      "min-dissipation",
      "max-power",
      "ascendency",
    ]);
    expect(FILTERS.map((f) => f.id)).toEqual(["all", "physics", "ecology"]);
    expect(FILTERS.map((f) => f.label)).toEqual(["All", "Physics framing", "Ecology framing"]);
  });
});

describe("validateDebates", () => {
  it("accepts well-formed data and returns its principles", () => {
    const d = fixture();
    expect(validateDebates(d, { hasSource })).toBe(d.principles);
  });

  it("accepts data with every one of the six ids, in any order", () => {
    const d = fixture();
    d.principles.reverse();
    expect(() => validateDebates(d, { hasSource, ids: PRINCIPLE_IDS })).not.toThrow();
  });

  it("rejects a missing or extra principle when ids are required", () => {
    const d = fixture();
    d.principles.pop();
    expect(() => validateDebates(d, { hasSource, ids: PRINCIPLE_IDS })).toThrow(/ascendency/);
    const e = fixture();
    e.principles.push(principle("gaia", "ecology", [7]));
    expect(() => validateDebates(e, { hasSource, ids: PRINCIPLE_IDS })).toThrow(/gaia/);
  });

  it("rejects duplicate ids", () => {
    const d = fixture();
    d.principles[1] = principle("max-exergy-storage", "ecology", [5]);
    expect(() => validateDebates(d, { hasSource })).toThrow(/duplicate/i);
  });

  it("rejects an unknown framing", () => {
    const d = fixture() as unknown as { principles: Record<string, unknown>[] };
    d.principles[0].framing = "both";
    expect(() => validateDebates(d, { hasSource })).toThrow(/framing/);
  });

  it("rejects an empty text, a missing block or an empty name", () => {
    const a = fixture();
    a.principles[2].evidence.text = " ";
    expect(() => validateDebates(a, { hasSource })).toThrow(/evidence/);
    const b = fixture() as unknown as { principles: Record<string, unknown>[] };
    delete b.principles[2].fits;
    expect(() => validateDebates(b, { hasSource })).toThrow(/fits/);
    const c = fixture();
    c.principles[0].name = "";
    expect(() => validateDebates(c, { hasSource })).toThrow(/name/);
  });

  it("rejects a block with no citations, or an unknown source key", () => {
    const a = fixture();
    a.principles[0].claim.cite = [];
    expect(() => validateDebates(a, { hasSource })).toThrow(/claim/);
    const b = fixture();
    b.principles[3].objection.cite = [{ source: "nope", at: "§2" }];
    expect(() => validateDebates(b, { hasSource })).toThrow(/nope/);
  });

  it("rejects chapters outside 1–8 or not integers, and an empty chapter list", () => {
    for (const chapters of [[0], [9], [2.5], []]) {
      const d = fixture();
      d.principles[0].chapters = chapters;
      expect(() => validateDebates(d, { hasSource })).toThrow(/chapters/);
    }
  });

  it("rejects data without a principles array", () => {
    expect(() => validateDebates({}, { hasSource })).toThrow(/principles/);
    expect(() => validateDebates(null, { hasSource })).toThrow(/principles/);
  });
});

describe("filterPrinciples", () => {
  const ps = fixture().principles;

  it("keeps every principle for 'all', in order", () => {
    expect(filterPrinciples(ps, "all")).toEqual(ps);
  });

  it("keeps only the chosen framing, in order", () => {
    expect(filterPrinciples(ps, "physics").map((p) => p.id)).toEqual([
      "max-entropy-production",
      "min-dissipation",
      "max-power",
    ]);
    expect(filterPrinciples(ps, "ecology").map((p) => p.id)).toEqual([
      "max-exergy-storage",
      "max-exergy-degradation",
      "ascendency",
    ]);
  });
});

describe("selectionAfterFilter", () => {
  const ps = fixture().principles;

  it("keeps the current selection if it is still shown", () => {
    expect(selectionAfterFilter(ps, "physics", "max-power")).toBe("max-power");
    expect(selectionAfterFilter(ps, "all", "ascendency")).toBe("ascendency");
  });

  it("falls back to the first shown principle otherwise", () => {
    expect(selectionAfterFilter(ps, "physics", "ascendency")).toBe("max-entropy-production");
    expect(selectionAfterFilter(ps, "ecology", null)).toBe("max-exergy-storage");
  });

  it("returns null when nothing is shown", () => {
    expect(selectionAfterFilter([], "all", "max-power")).toBeNull();
  });
});

describe("groupCites", () => {
  it("merges locators from the same source, in order of first appearance", () => {
    expect(
      groupCites([
        { source: "srcA", at: "Table 1" },
        { source: "srcB", at: "§2a" },
        { source: "srcA", at: "§7.3" },
      ]),
    ).toEqual([
      { source: "srcA", at: ["Table 1", "§7.3"] },
      { source: "srcB", at: ["§2a"] },
    ]);
  });

  it("drops empty or repeated locators", () => {
    expect(
      groupCites([{ source: "srcA" }, { source: "srcA", at: "§1" }, { source: "srcA", at: "§1" }]),
    ).toEqual([{ source: "srcA", at: ["§1"] }]);
  });
});
