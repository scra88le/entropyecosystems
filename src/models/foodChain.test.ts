import { describe, expect, it } from "vitest";
import {
  DEFAULT_EPS,
  DEFAULT_F0,
  DEFAULT_LEVELS,
  EPS_RANGE,
  LEVEL_NAMES,
  SOURCES,
  THRESHOLD_TOLERANCE,
  flows,
  levelsWithAtLeast,
  notPassedOn,
} from "./foodChain";

/** ε values across the slider, 3 % to 25 % in 1 % steps. */
const EPS_STEPS = Array.from({ length: 23 }, (_, i) => (3 + i) / 100);

describe("foodChain: constants and defaults", () => {
  it("uses the defaults from the brief and the mock-up", () => {
    expect(DEFAULT_F0).toBe(1000);
    expect(DEFAULT_EPS).toBe(0.1);
    expect(DEFAULT_LEVELS).toBe(4);
    expect(EPS_RANGE).toEqual({ min: 0.03, max: 0.25 });
    expect(LEVEL_NAMES).toEqual(["Producers", "Herbivores", "Carnivores", "Top predators"]);
    expect(LEVEL_NAMES).toHaveLength(DEFAULT_LEVELS);
  });

  it("names its sources", () => {
    expect(SOURCES).toEqual({ tenth: "cushman2023", trophicDynamics: "lindeman1942" });
  });
});

describe("foodChain: CLAUDE.md anchors", () => {
  it("F_n = F_0 εⁿ", () => {
    for (const eps of EPS_STEPS) {
      for (const F0 of [1, 1000, 12345.6]) {
        const F = flows(F0, eps, 6);
        expect(F).toHaveLength(6);
        F.forEach((v, n) => {
          const want = F0 * eps ** n;
          expect(Math.abs(v - want)).toBeLessThanOrEqual(1e-12 * want);
        });
      }
    }
    expect(flows(1000, 0.1, 4)[0]).toBe(1000);
  });

  it("not passed on at each step = F_n − F_(n+1) = F_n (1 − ε)", () => {
    for (const eps of EPS_STEPS) {
      const F = flows(DEFAULT_F0, eps, DEFAULT_LEVELS);
      const L = notPassedOn(F);
      expect(L).toHaveLength(DEFAULT_LEVELS - 1);
      L.forEach((v, n) => {
        expect(v).toBe(F[n] - F[n + 1]);
        expect(v).toBeCloseTo(F[n] * (1 - eps), 9);
      });
    }
  });

  it("energy closes: total not passed on + flow into the top level = F_0", () => {
    for (const eps of EPS_STEPS) {
      for (const levels of [1, 2, 4, 7]) {
        const F = flows(DEFAULT_F0, eps, levels);
        const lost = notPassedOn(F).reduce((a, b) => a + b, 0);
        expect(Math.abs(lost + F[F.length - 1] - DEFAULT_F0)).toBeLessThan(1e-9);
      }
    }
  });
});

describe("foodChain: invariants and edge cases", () => {
  it("flows fall monotonically and losses are non-negative", () => {
    for (const eps of EPS_STEPS) {
      const F = flows(DEFAULT_F0, eps, 8);
      for (let n = 1; n < F.length; n++) expect(F[n]).toBeLessThan(F[n - 1]);
      for (const v of notPassedOn(F)) expect(v).toBeGreaterThan(0);
    }
  });

  it("ε = 0.05: the top level gets 0.125 < 1 unit, so 3 levels have ≥ 1", () => {
    const F = flows(DEFAULT_F0, 0.05, DEFAULT_LEVELS);
    expect(F[3]).toBeCloseTo(0.125, 12);
    expect(F[3]).toBeLessThan(1);
    expect(levelsWithAtLeast(F)).toBe(3);
  });

  it("ε = 0.10: the top level gets 1 unit (to round-off), so all 4 levels have ≥ 1", () => {
    const F = flows(DEFAULT_F0, 0.1, DEFAULT_LEVELS);
    expect(F[3]).toBeCloseTo(1, 12);
    expect(levelsWithAtLeast(F)).toBe(4);
    expect(levelsWithAtLeast(F, 1)).toBe(4);
  });

  it("the threshold has a tiny relative tolerance, so 1 − 1e-12 counts and 1 − 1e-6 does not", () => {
    expect(THRESHOLD_TOLERANCE).toBeGreaterThan(0);
    expect(THRESHOLD_TOLERANCE).toBeLessThanOrEqual(1e-9);
    // Computed as F0·ε³ rather than by repeated multiplication: 1.0000000000000002.
    expect(levelsWithAtLeast([1000, 100, 10, 1000 * 0.1 ** 3])).toBe(4);
    expect(levelsWithAtLeast([1000, 100, 10, 1 - 1e-12])).toBe(4);
    expect(levelsWithAtLeast([1000, 100, 10, 1 - 1e-6])).toBe(3);
    expect(levelsWithAtLeast([1000, 100, 10, 0.999])).toBe(3);
    expect(levelsWithAtLeast([5, 4, 3], 3)).toBe(3);
    expect(levelsWithAtLeast([5, 4, 3], 4)).toBe(2);
  });

  it("levels with ≥ 1 unit across the slider: 2 at 3 %, 3 from 4 % to 9 %, 4 from 10 %", () => {
    // Carnivores fall below 1 unit when 1000 ε² < 1, i.e. ε < 3.16 %; top predators when ε < 10 %.
    for (const eps of EPS_STEPS) {
      const n = levelsWithAtLeast(flows(DEFAULT_F0, eps, DEFAULT_LEVELS));
      expect(n).toBe(eps < Math.sqrt(0.001) ? 2 : eps < 0.1 - 1e-12 ? 3 : 4);
    }
  });

  it("zero production: every flow and loss is zero", () => {
    const F = flows(0, DEFAULT_EPS, DEFAULT_LEVELS);
    expect(F).toEqual([0, 0, 0, 0]);
    expect(notPassedOn(F)).toEqual([0, 0, 0]);
    expect(levelsWithAtLeast(F)).toBe(0);
  });

  it("ε = 0: nothing is passed on; one level only", () => {
    const F = flows(DEFAULT_F0, 0, DEFAULT_LEVELS);
    expect(F).toEqual([1000, 0, 0, 0]);
    expect(notPassedOn(F)).toEqual([1000, 0, 0]);
  });

  it("a single level has no transfers", () => {
    expect(flows(DEFAULT_F0, DEFAULT_EPS, 1)).toEqual([1000]);
    expect(notPassedOn([1000])).toEqual([]);
  });

  it("does not mutate its input", () => {
    const F = flows(DEFAULT_F0, DEFAULT_EPS, DEFAULT_LEVELS);
    const copy = [...F];
    notPassedOn(F);
    levelsWithAtLeast(F);
    expect(F).toEqual(copy);
  });
});

describe("foodChain: invalid inputs", () => {
  it("rejects bad production, efficiency or level count", () => {
    for (const bad of [-1, Number.NaN, Infinity]) {
      expect(() => flows(bad, DEFAULT_EPS, 4)).toThrow(RangeError);
    }
    // ε = 1 would pass everything on with no loss, which no real transfer can do.
    for (const bad of [-0.01, 1, 1.5, Number.NaN]) {
      expect(() => flows(DEFAULT_F0, bad, 4)).toThrow(RangeError);
    }
    for (const bad of [0, -1, 2.5, Number.NaN]) {
      expect(() => flows(DEFAULT_F0, DEFAULT_EPS, bad)).toThrow(RangeError);
    }
  });

  it("rejects flows that are negative, non-finite or rising", () => {
    expect(() => notPassedOn([])).toThrow(RangeError);
    expect(() => notPassedOn([10, -1])).toThrow(RangeError);
    expect(() => notPassedOn([10, Number.NaN])).toThrow(RangeError);
    expect(() => notPassedOn([10, 20])).toThrow(RangeError);
    expect(() => levelsWithAtLeast([10, Infinity])).toThrow(RangeError);
    expect(() => levelsWithAtLeast([10, 1], -1)).toThrow(RangeError);
    expect(() => levelsWithAtLeast([10, 1], Number.NaN)).toThrow(RangeError);
  });
});
