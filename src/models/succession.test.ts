import { describe, expect, it } from "vitest";
import {
  DEFAULTS,
  DEFAULT_T,
  SAHARA_ET,
  SOURCES,
  T_RANGE,
  curve,
  state,
  timeToShare,
} from "./succession";

/** Evenly spaced samples from a to b inclusive. */
function linspace(a: number, b: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
}

const ts = linspace(0, 400, 4001);

describe("succession: constants and defaults", () => {
  it("uses the stated parameters", () => {
    expect(DEFAULTS).toEqual({
      tauC: 15,
      tMid: 90,
      width: 25,
      etMax: 0.7,
      et0: 0.02,
      tauE: 30,
      coolingMax: 25,
    });
    expect(T_RANGE).toEqual({ min: 0, max: 400 });
    expect(DEFAULT_T).toBe(40);
    expect(SAHARA_ET).toBe(0.02);
  });

  it("names its sources", () => {
    expect(SOURCES).toEqual({ review: "nielsen2020", vegetation: "kleidon2023" });
  });
});

describe("succession: values at clearing (t = 0)", () => {
  it("captured and stored start at zero, ET at the bare-ground share, no cooling", () => {
    const s = state(0);
    expect(s.t).toBe(0);
    expect(s.captured).toBe(0);
    expect(s.stored).toBe(0);
    expect(s.et).toBe(DEFAULTS.et0);
    expect(s.cooling).toBe(0);
  });
});

describe("succession: values at 400 yr", () => {
  it("stored reaches exactly 1; ET is within 1e-3 of 0.70; cooling within 0.1 K of 25 K", () => {
    const s = state(400);
    expect(s.stored).toBe(1);
    expect(Math.abs(s.et - 0.7)).toBeLessThan(1e-3);
    expect(s.et).toBeLessThanOrEqual(0.7);
    expect(s.captured).toBeGreaterThan(0.999999);
    expect(s.cooling).toBeGreaterThan(24.9);
  });
});

describe("succession: invariants", () => {
  const all = ts.map((t) => state(t));

  it("every share is within its bounds", () => {
    for (const s of all) {
      expect(s.captured).toBeGreaterThanOrEqual(0);
      expect(s.captured).toBeLessThanOrEqual(1);
      expect(s.stored).toBeGreaterThanOrEqual(0);
      expect(s.stored).toBeLessThanOrEqual(1);
      expect(s.et).toBeGreaterThanOrEqual(DEFAULTS.et0);
      expect(s.et).toBeLessThanOrEqual(DEFAULTS.etMax);
      expect(s.cooling).toBeGreaterThanOrEqual(0);
      expect(s.cooling).toBeLessThanOrEqual(25);
    }
  });

  it("every curve rises monotonically with time", () => {
    for (let i = 1; i < all.length; i++) {
      const a = all[i - 1];
      const b = all[i];
      expect(b.captured).toBeGreaterThanOrEqual(a.captured);
      expect(b.stored).toBeGreaterThan(a.stored);
      expect(b.et).toBeGreaterThanOrEqual(a.et);
      expect(b.cooling).toBeGreaterThanOrEqual(a.cooling);
    }
    // Strictly rising where the change is resolvable in double precision.
    expect(state(100).captured).toBeGreaterThan(state(99).captured);
    expect(state(100).et).toBeGreaterThan(state(99).et);
  });

  it("cooling is ΔT_max times the ET gain as a share of its range", () => {
    for (const t of [0, 10, 40, 90, 200, 400]) {
      const s = state(t);
      expect(s.cooling).toBeCloseTo((25 * (s.et - 0.02)) / (0.7 - 0.02), 10);
    }
  });

  it("exergy captured levels off early while exergy stored keeps rising (Nielsen 2020 §7.7)", () => {
    const c90 = timeToShare("captured", 0.9);
    const s50 = timeToShare("stored", 0.5);
    const s90 = timeToShare("stored", 0.9);
    console.log(
      `captured 90%: ${c90.toFixed(1)} yr; stored 50%: ${s50.toFixed(1)} yr; ` +
        `stored 90%: ${s90.toFixed(1)} yr`,
    );
    expect(c90).toBeLessThan(s50);
    expect(c90).toBeLessThan(s90 / 3);
    expect(state(c90).stored).toBeLessThan(0.2);
  });
});

describe("succession: timeToShare", () => {
  it("inverts the curves", () => {
    for (const share of [0.01, 0.1, 0.5, 0.9, 0.99]) {
      expect(state(timeToShare("captured", share)).captured).toBeCloseTo(share, 10);
      expect(state(timeToShare("stored", share)).stored).toBeCloseTo(share, 10);
    }
  });

  it("matches closed forms at known points", () => {
    expect(timeToShare("captured", 0.9)).toBeCloseTo(15 * Math.log(10), 10);
    expect(timeToShare("captured", 0)).toBe(0);
    expect(timeToShare("stored", 0)).toBe(0);
    expect(timeToShare("stored", 1)).toBe(400);
  });

  it("returns Infinity for a share not reached within 400 yr", () => {
    expect(timeToShare("captured", 1)).toBe(Infinity);
    expect(timeToShare("captured", 0.5, { ...DEFAULTS, tauC: 1000 })).toBe(Infinity);
  });

  it("rejects a share outside [0, 1] or an unknown key", () => {
    expect(() => timeToShare("captured", -0.1)).toThrow(RangeError);
    expect(() => timeToShare("stored", 1.1)).toThrow(RangeError);
    expect(() => timeToShare("stored", Number.NaN)).toThrow(RangeError);
    // @ts-expect-error: deliberately invalid key
    expect(() => timeToShare("et", 0.5)).toThrow(RangeError);
  });
});

describe("succession: curve", () => {
  it("samples n points evenly over [0, 400] yr, matching state()", () => {
    const c = curve(DEFAULTS, 5);
    expect(c.map((s) => s.t)).toEqual([0, 100, 200, 300, 400]);
    expect(c[2]).toEqual(state(200));
  });

  it("rejects fewer than two points or a non-integer count", () => {
    expect(() => curve(DEFAULTS, 1)).toThrow(RangeError);
    expect(() => curve(DEFAULTS, 2.5)).toThrow(RangeError);
  });
});

describe("succession: determinism and validation", () => {
  it("is deterministic", () => {
    expect(state(123.4)).toEqual(state(123.4));
    expect(curve(DEFAULTS, 41)).toEqual(curve(DEFAULTS, 41));
  });

  it("rejects t outside [0, 400] yr or not finite", () => {
    for (const t of [-1, 400.01, Number.NaN, Infinity]) {
      expect(() => state(t)).toThrow(RangeError);
    }
  });

  it("rejects invalid parameters", () => {
    const bad = [
      { tauC: 0 },
      { tauC: -1 },
      { width: 0 },
      { tauE: Number.NaN },
      { coolingMax: 0 },
      { tMid: Infinity },
      { et0: -0.01 },
      { etMax: 1.2 },
      { et0: 0.7, etMax: 0.7 },
      { et0: 0.8, etMax: 0.7 },
    ];
    for (const b of bad) {
      expect(() => state(10, { ...DEFAULTS, ...b })).toThrow(RangeError);
    }
  });
});
