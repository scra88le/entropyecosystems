import { describe, expect, it } from "vitest";
import {
  ALBEDO_RANGE,
  DEFAULT_ALBEDO,
  DEFAULT_SOLAR_TEMPERATURE,
  SOLAR_CONSTANT,
  SOLAR_TEMPERATURE_RANGE,
  STEFAN_BOLTZMANN,
  entropyBudget,
} from "./entropyBudget";

/** Evenly spaced samples from a to b inclusive. */
function linspace(a: number, b: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
}

describe("entropyBudget: constants and defaults", () => {
  it("uses the sourced values", () => {
    expect(SOLAR_CONSTANT).toBe(1361);
    expect(DEFAULT_ALBEDO).toBe(0.3);
    expect(DEFAULT_SOLAR_TEMPERATURE).toBe(5772);
    expect(STEFAN_BOLTZMANN).toBe(5.670374419e-8);
  });

  it("exposes the illustrative slider ranges", () => {
    expect(ALBEDO_RANGE).toEqual({ min: 0, max: 0.7 });
    expect(SOLAR_TEMPERATURE_RANGE).toEqual({ min: 3000, max: 9000 });
  });
});

describe("entropyBudget: CLAUDE.md anchors (S = 1361, α = 0.3, T☉ = 5772 K)", () => {
  const r = entropyBudget({ solarConstant: 1361, albedo: 0.3, solarTemperature: 5772 });

  it("absorbed flux J ≈ 238 W m⁻²", () => {
    expect(Math.abs(r.absorbedFlux - 238)).toBeLessThan(0.5);
    expect(r.absorbedFlux).toBeCloseTo(238.175, 6);
  });

  it("emission temperature Tₑ ≈ 255 K", () => {
    expect(Math.abs(r.emissionTemperature - 255)).toBeLessThan(0.5);
  });

  it("net entropy export σ ≈ 1.19 W m⁻² K⁻¹", () => {
    expect(Math.abs(r.netExport - 1.19)).toBeLessThan(0.01);
  });

  it("defaults reproduce the anchors", () => {
    expect(entropyBudget()).toEqual(r);
  });

  it("ratio out/in = T☉/Tₑ ≈ 22.7", () => {
    expect(r.ratio).not.toBeNull();
    expect(r.ratio!).toBeCloseTo(5772 / r.emissionTemperature, 10);
    expect(r.ratio!).toBeCloseTo(r.entropyOut / r.entropyIn, 10);
    expect(Math.abs(r.ratio! - 22.7)).toBeLessThan(0.1);
  });

  it("net export equals out − in", () => {
    expect(r.netExport).toBeCloseTo(r.entropyOut - r.entropyIn, 12);
  });

  it("entropy fluxes are (4/3) J / T", () => {
    expect(r.entropyIn).toBeCloseTo(((4 / 3) * r.absorbedFlux) / 5772, 12);
    expect(r.entropyOut).toBeCloseTo(((4 / 3) * r.absorbedFlux) / r.emissionTemperature, 12);
  });

  it("exergy share follows Petela with T₀ = Tₑ", () => {
    const x = r.emissionTemperature / 5772;
    expect(r.exergyShare).toBeCloseTo(1 - (4 / 3) * x + (1 / 3) * x ** 4, 12);
    expect(r.exergyShare).toBeGreaterThan(0.9);
    expect(r.exergyShare).toBeLessThan(1);
  });
});

describe("entropyBudget: invariants", () => {
  it("energy balance σ_SB Tₑ⁴ = J across albedos", () => {
    for (const albedo of linspace(0, 0.99, 100)) {
      const r = entropyBudget({ albedo });
      const emitted = STEFAN_BOLTZMANN * r.emissionTemperature ** 4;
      expect(Math.abs(emitted - r.absorbedFlux) / r.absorbedFlux).toBeLessThan(1e-12);
    }
  });

  it("net export ≥ 0 whenever T☉ ≥ Tₑ", () => {
    for (const albedo of linspace(0, 1, 51)) {
      for (const solarTemperature of linspace(300, 9000, 59)) {
        const r = entropyBudget({ albedo, solarTemperature });
        if (solarTemperature >= r.emissionTemperature) {
          expect(r.netExport).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it("net export is 0 and exergy share is 0 when T☉ = Tₑ (no gradient)", () => {
    for (const albedo of [0, 0.3, 0.7, 0.95]) {
      const te = entropyBudget({ albedo }).emissionTemperature;
      const r = entropyBudget({ albedo, solarTemperature: te });
      expect(Math.abs(r.netExport)).toBeLessThan(1e-12);
      expect(Math.abs(r.exergyShare)).toBeLessThan(1e-12);
      expect(r.ratio!).toBeCloseTo(1, 12);
    }
  });

  it("net export strictly decreases as albedo rises over [0, 0.99]", () => {
    let prev = Infinity;
    for (const albedo of linspace(0, 0.99, 199)) {
      const { netExport } = entropyBudget({ albedo });
      expect(netExport).toBeLessThan(prev);
      prev = netExport;
    }
  });

  it("exergy share lies in [0, 1] over the slider ranges", () => {
    for (const albedo of linspace(ALBEDO_RANGE.min, ALBEDO_RANGE.max, 36)) {
      for (const solarTemperature of linspace(
        SOLAR_TEMPERATURE_RANGE.min,
        SOLAR_TEMPERATURE_RANGE.max,
        61,
      )) {
        const r = entropyBudget({ albedo, solarTemperature });
        expect(r.exergyShare).toBeGreaterThanOrEqual(0);
        expect(r.exergyShare).toBeLessThanOrEqual(1);
      }
    }
  });

  it("every output is finite over the slider ranges", () => {
    for (const albedo of linspace(ALBEDO_RANGE.min, ALBEDO_RANGE.max, 15)) {
      for (const solarTemperature of linspace(
        SOLAR_TEMPERATURE_RANGE.min,
        SOLAR_TEMPERATURE_RANGE.max,
        13,
      )) {
        const r = entropyBudget({ albedo, solarTemperature });
        for (const v of Object.values(r)) expect(Number.isFinite(v)).toBe(true);
      }
    }
  });

  it("the solar temperature does not change J or Tₑ", () => {
    const a = entropyBudget({ solarTemperature: 3000 });
    const b = entropyBudget({ solarTemperature: 9000 });
    expect(a.absorbedFlux).toBe(b.absorbedFlux);
    expect(a.emissionTemperature).toBe(b.emissionTemperature);
    expect(a.entropyOut).toBe(b.entropyOut);
    expect(a.entropyIn).toBeGreaterThan(b.entropyIn);
  });
});

describe("entropyBudget: edge cases", () => {
  it("albedo = 1 absorbs nothing: zeros, no NaN or Infinity, ratio null", () => {
    const r = entropyBudget({ albedo: 1 });
    expect(r.absorbedFlux).toBe(0);
    expect(r.emissionTemperature).toBe(0);
    expect(r.entropyIn).toBe(0);
    expect(r.entropyOut).toBe(0);
    expect(r.netExport).toBe(0);
    expect(r.exergyShare).toBe(0);
    expect(r.ratio).toBeNull();
  });

  it("solar constant = 0 behaves like albedo = 1", () => {
    const r = entropyBudget({ solarConstant: 0 });
    expect(r.absorbedFlux).toBe(0);
    expect(r.netExport).toBe(0);
    expect(r.ratio).toBeNull();
  });

  it("albedo = 0 gives the largest export", () => {
    const r = entropyBudget({ albedo: 0 });
    expect(r.absorbedFlux).toBeCloseTo(1361 / 4, 10);
    expect(r.netExport).toBeGreaterThan(entropyBudget().netExport);
  });

  it("rejects invalid inputs with a RangeError", () => {
    expect(() => entropyBudget({ albedo: -0.01 })).toThrow(RangeError);
    expect(() => entropyBudget({ albedo: 1.01 })).toThrow(RangeError);
    expect(() => entropyBudget({ albedo: Number.NaN })).toThrow(RangeError);
    expect(() => entropyBudget({ solarTemperature: 0 })).toThrow(RangeError);
    expect(() => entropyBudget({ solarTemperature: -5772 })).toThrow(RangeError);
    expect(() => entropyBudget({ solarTemperature: Infinity })).toThrow(RangeError);
    expect(() => entropyBudget({ solarConstant: -1 })).toThrow(RangeError);
    expect(() => entropyBudget({ solarConstant: Number.NaN })).toThrow(RangeError);
  });
});
