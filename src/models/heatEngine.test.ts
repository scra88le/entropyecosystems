import { describe, expect, it } from "vitest";
import {
  DEFAULT_FLUX,
  DEFAULT_PARAMS,
  SOURCES,
  analyticOptimum,
  carnotMax,
  engine,
  fluxRange,
  maxEntropyProduction,
  maxPower,
  powerDerivative,
} from "./heatEngine";

/** Evenly spaced samples from a to b inclusive. */
function linspace(a: number, b: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
}

const R = 240;
const Tc = 255;
const P = { R, Tc, deltaTMax: 60 };
const fluxes = linspace(0, R, 2401);

describe("heatEngine: constants and defaults", () => {
  it("uses R = 240 W m⁻², T_c = 255 K, ΔT_max = 60 K", () => {
    expect(DEFAULT_PARAMS).toEqual(P);
    expect(fluxRange()).toEqual({ min: 0, max: 240 });
    expect(fluxRange({ ...P, R: 100 })).toEqual({ min: 0, max: 100 });
    expect(DEFAULT_FLUX).toBeCloseTo(0.2 * R, 12);
  });

  it("names its sources", () => {
    expect(SOURCES.maxPower).toBe("kleidon2023");
    expect(SOURCES.carnot).toBe("kleidon2023");
    expect(SOURCES.absorbed).toEqual(["stephens2015", "prsa2016"]);
    expect(SOURCES.emission).toEqual(["stephens2015", "codata2018"]);
    expect(SOURCES.curzonAhlborn).toBe("curzon1975");
  });
});

describe("heatEngine: CLAUDE.md anchors (R = 240 W m⁻², T_c = 255 K, ΔT_max = 60 K)", () => {
  it("power peaks at J ≈ 0.53 R", () => {
    const best = maxPower(P);
    console.log(
      `J_opt / R = ${best.x.toFixed(4)}, J_opt = ${best.J.toFixed(2)} W m⁻², ` +
        `P_max = ${best.power.toFixed(3)} W m⁻², η = ${(best.eta * 100).toFixed(2)}%`,
    );
    expect(best.x).toBeGreaterThan(0.52);
    expect(best.x).toBeLessThan(0.54);
    expect(best.J / R).toBeCloseTo(best.x, 12);
  });

  it("entropy production is never negative for J in [0, R]", () => {
    for (const J of fluxes) expect(engine(J, P).entropyProduction).toBeGreaterThanOrEqual(0);
  });
});

describe("heatEngine: invariants", () => {
  it("no power with no flux or with no gradient left: P(0) = P(R) = 0", () => {
    expect(engine(0, P).power).toBe(0);
    expect(engine(R, P).power).toBe(0);
    expect(engine(R, P).deltaT).toBe(0);
    expect(engine(R, P).eta).toBe(0);
    expect(engine(0, P).entropyProduction).toBe(0);
    expect(engine(R, P).entropyProduction).toBe(0);
  });

  it("follows x = J/R, ΔT = ΔT_max(1 − x), T_h = T_c + ΔT, η = ΔT/T_h, P = J η", () => {
    const r = engine(48, P);
    expect(r.x).toBeCloseTo(0.2, 15);
    expect(r.deltaT).toBeCloseTo(48, 12);
    expect(r.Th).toBeCloseTo(303, 12);
    expect(r.eta).toBeCloseTo(48 / 303, 15);
    expect(r.power).toBeCloseTo((48 * 48) / 303, 12);
  });

  it("efficiency never exceeds the largest Carnot efficiency ΔT_max/(T_c + ΔT_max)", () => {
    const cap = carnotMax(P);
    expect(cap).toBeCloseTo(60 / 315, 15);
    for (const J of fluxes) {
      const { eta } = engine(J, P);
      expect(eta).toBeGreaterThanOrEqual(0);
      expect(eta).toBeLessThanOrEqual(cap);
    }
    expect(engine(0, P).eta).toBeCloseTo(cap, 15);
  });

  it("σ = J (1/T_c − 1/T_h) = P / T_c to round-off, so σ and P peak at the same J", () => {
    for (const J of fluxes) {
      const r = engine(J, P);
      expect(Math.abs(r.entropyProduction - J * (1 / Tc - 1 / r.Th))).toBeLessThan(1e-15);
      if (r.power > 0) {
        expect(Math.abs(r.entropyProduction - r.power / Tc) / r.entropyProduction).toBeLessThan(
          1e-12,
        );
      }
    }
    const a = maxPower(P);
    const b = maxEntropyProduction(P);
    expect(Math.abs(a.J - b.J)).toBeLessThan(1e-6);
    expect(b.entropyProduction).toBeCloseTo(a.power / Tc, 12);
  });

  it("the efficiency at maximum power is about half the largest Carnot efficiency", () => {
    const { eta } = maxPower(P);
    const half = carnotMax(P) / 2;
    expect(Math.abs(eta - half) / half).toBeLessThan(0.1);
    // Exactly 1 − √(T_c / T_h,max) here (T_h at maximum power is √(T_c T_h,max)).
    expect(eta).toBeCloseTo(1 - Math.sqrt(Tc / (Tc + 60)), 9);
  });

  it("golden-section maximum agrees with the root of the analytic derivative", () => {
    for (const params of [
      P,
      { R: 100, Tc: 280, deltaTMax: 20 },
      { R: 340, Tc: 200, deltaTMax: 150 },
    ]) {
      const best = maxPower(params);
      const exact = analyticOptimum(params);
      expect(Math.abs(best.J - exact) / params.R).toBeLessThan(1e-8);
      // The analytic derivative vanishes there, and changes sign from + to −.
      expect(Math.abs(powerDerivative(exact, params))).toBeLessThan(1e-12);
      expect(powerDerivative(0.99 * exact, params)).toBeGreaterThan(0);
      expect(powerDerivative(Math.min(params.R, 1.01 * exact), params)).toBeLessThan(0);
      // And the search beats every sample on a fine grid.
      for (const J of linspace(0, params.R, 1001)) {
        expect(engine(J, params).power).toBeLessThanOrEqual(best.power + 1e-12);
      }
    }
  });

  it("the analytic derivative matches a finite difference", () => {
    for (const J of linspace(1, R - 1, 40)) {
      const h = 1e-5;
      const fd = (engine(J + h, P).power - engine(J - h, P).power) / (2 * h);
      expect(Math.abs(powerDerivative(J, P) - fd)).toBeLessThan(1e-8);
    }
  });

  it("power has a single interior maximum: rising before it, falling after", () => {
    const xOpt = maxPower(P).x;
    let prev = -Infinity;
    for (const J of fluxes) {
      const { power, x } = engine(J, P);
      if (x <= xOpt) expect(power).toBeGreaterThan(prev);
      else expect(power).toBeLessThan(prev);
      prev = power;
    }
  });

  it("a small gradient puts the optimum close to R/2", () => {
    const { x } = maxPower({ R, Tc, deltaTMax: 0.01 });
    expect(Math.abs(x - 0.5)).toBeLessThan(1e-4);
  });

  it("defaults reproduce the explicit parameters", () => {
    expect(engine(DEFAULT_FLUX)).toEqual(engine(DEFAULT_FLUX, P));
    expect(maxPower()).toEqual(maxPower(P));
  });
});

describe("heatEngine: invalid inputs", () => {
  it("rejects J outside [0, R] or non-finite", () => {
    for (const J of [-1e-9, R + 1e-9, Number.NaN, Infinity]) {
      expect(() => engine(J, P)).toThrow(RangeError);
      expect(() => powerDerivative(J, P)).toThrow(RangeError);
    }
  });

  it("rejects non-positive or non-finite R, T_c and ΔT_max", () => {
    for (const bad of [0, -1, Number.NaN, Infinity]) {
      expect(() => engine(0, { ...P, R: bad })).toThrow(RangeError);
      expect(() => engine(10, { ...P, Tc: bad })).toThrow(RangeError);
      expect(() => engine(10, { ...P, deltaTMax: bad })).toThrow(RangeError);
      expect(() => maxPower({ ...P, Tc: bad })).toThrow(RangeError);
      expect(() => maxEntropyProduction({ ...P, deltaTMax: bad })).toThrow(RangeError);
      expect(() => analyticOptimum({ ...P, R: bad })).toThrow(RangeError);
      expect(() => fluxRange({ ...P, R: bad })).toThrow(RangeError);
    }
  });
});
