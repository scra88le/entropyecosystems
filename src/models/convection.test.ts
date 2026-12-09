import { describe, expect, it } from "vitest";
import {
  DEFAULT_KAPPA,
  DEFAULT_NX,
  DEFAULT_NY,
  DEFAULT_PRANDTL,
  DEFAULT_RATIO,
  LATTICE_SOUND_SPEED,
  RATIO_RANGE,
  RA_C,
  countCells,
  createConvection,
  mulberry32,
  runToSteady,
  type ConvectionOptions,
} from "./convection";
import curve from "../data/convection-curve.json" with { type: "json" };

/** Reduced grid for the slow tests: same aspect ratio (4) as the shipped 128 × 32. */
const SMALL = { nx: 64, ny: 16 } as const;

/** Thermal diffusion time d²/κ in lattice steps. */
const diffusionTime = (ny: number, kappa = DEFAULT_KAPPA) => (ny * ny) / kappa;

/**
 * Growth rate of the kinetic energy, d ln KE / dt, in units of κ/d², measured after the
 * initial transients have decayed. Linear regime: tiny perturbation.
 */
function growthRate(ratio: number, opts: ConvectionOptions = {}): number {
  const ny = opts.ny ?? SMALL.ny;
  const sim = createConvection({ ...SMALL, ratio, amplitude: 1e-4, seed: 7, ...opts });
  const td = diffusionTime(ny, sim.kappa);
  const t0 = Math.round(1.5 * td);
  const window = Math.round(0.75 * td);
  sim.step(t0);
  const ke0 = sim.kineticEnergy();
  sim.step(window);
  const ke1 = sim.kineticEnergy();
  return Math.log(ke1 / ke0) / (window / td);
}

describe("convection: constants", () => {
  it("uses the sourced critical Rayleigh number and the documented defaults", () => {
    expect(RA_C).toBe(1707.762);
    expect(DEFAULT_NX).toBe(128);
    expect(DEFAULT_NY).toBe(32);
    expect(DEFAULT_PRANDTL).toBe(0.71);
    expect(DEFAULT_RATIO).toBe(0.6);
    expect(RATIO_RANGE).toEqual({ min: 0.2, max: 5 });
  });

  it("keeps both relaxation times in the stable range", () => {
    const sim = createConvection();
    expect(sim.tau).toBeGreaterThan(0.55);
    expect(sim.tau).toBeLessThan(2);
    expect(sim.tauT).toBeGreaterThan(0.55);
    expect(sim.tauT).toBeLessThan(2);
    expect(sim.nu / sim.kappa).toBeCloseTo(DEFAULT_PRANDTL, 12);
  });
});

describe("convection: CLAUDE.md anchor, onset between rigid plates at Ra_c ≈ 1708", () => {
  it("kinetic energy decays below Ra_c and grows above it; the zero crossing is within ±5% of 1708", () => {
    const ratios = [0.9, 0.95, 1.05, 1.1];
    const rates = ratios.map((r) => growthRate(r));
    // Signs bracket the onset.
    expect(rates[0]).toBeLessThan(0);
    expect(rates[1]).toBeLessThan(0);
    expect(rates[2]).toBeGreaterThan(0);
    expect(rates[3]).toBeGreaterThan(0);
    // Least-squares line through the four points; its root is the measured onset.
    const n = ratios.length;
    const mx = ratios.reduce((a, b) => a + b, 0) / n;
    const my = rates.reduce((a, b) => a + b, 0) / n;
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < n; i++) {
      sxy += (ratios[i] - mx) * (rates[i] - my);
      sxx += (ratios[i] - mx) ** 2;
    }
    const slope = sxy / sxx;
    const onsetRatio = mx - my / slope;
    const raC = onsetRatio * RA_C;
    console.info(
      `measured Ra_c at ${SMALL.nx}×${SMALL.ny}: ${raC.toFixed(1)} (rates ${rates.map((r) => r.toFixed(3)).join(", ")} per d²/κ)`,
    );
    expect(Math.abs(raC - 1708) / 1708).toBeLessThan(0.05);
  });
});

describe("convection: below onset (0.5 Ra_c)", () => {
  const sim = createConvection({ ...SMALL, ratio: 0.5, amplitude: 0.05, seed: 3 });
  sim.step(Math.round(3 * diffusionTime(SMALL.ny, sim.kappa)));

  it("decays to pure conduction: Nu → 1, velocity → 0", () => {
    expect(Math.abs(sim.nusselt() - 1)).toBeLessThan(0.01);
    expect(sim.maxSpeed()).toBeLessThan(1e-6);
    expect(sim.kineticEnergy()).toBeLessThan(1e-12);
    expect(sim.cellCount()).toBe(0);
  });

  it("has the linear conduction profile T = 1 − y/d", () => {
    const t = sim.temperature();
    const { nx, ny } = sim;
    let worst = 0;
    for (let y = 0; y < ny; y++) {
      const expected = 1 - (y + 0.5) / ny; // walls lie half a node outside the first and last rows
      for (let x = 0; x < nx; x++) worst = Math.max(worst, Math.abs(t[y * nx + x] - expected));
    }
    expect(worst).toBeLessThan(1e-3);
  });

  it("thermal dissipation equals its conduction value", () => {
    expect(sim.thermalDissipationRatio()).toBeCloseTo(1, 3);
  });
});

describe("convection: above onset (2 Ra_c)", () => {
  const sim = createConvection({ ...SMALL, ratio: 2, seed: 1 });
  const result = runToSteady(sim, { tolerance: 1e-5, maxSteps: 40 * diffusionTime(SMALL.ny) });

  it("settles to steady convection carrying clearly more heat than conduction", () => {
    console.info(
      `Nu at 2 Ra_c (${SMALL.nx}×${SMALL.ny}): ${sim.nusselt().toFixed(3)} after ${result.steps} steps; ` +
        `cells ${sim.cellCount()}; dissipation ratio ${sim.thermalDissipationRatio().toFixed(3)}`,
    );
    expect(result.converged).toBe(true);
    expect(sim.nusselt()).toBeGreaterThan(1.3);
    expect(sim.nusselt()).toBeLessThan(2.2);
    expect(sim.cellCount()).toBeGreaterThanOrEqual(2);
    expect(sim.cellCount() % 2).toBe(0);
  });

  it("satisfies the exact relation ⟨|∇T|²⟩ = (ΔT/d)² Nu in steady state (within 3%)", () => {
    const ratio = sim.thermalDissipationRatio() / sim.nusselt();
    expect(Math.abs(ratio - 1)).toBeLessThan(0.03);
  });

  it("stays at low Mach number", () => {
    expect(sim.maxSpeed() / LATTICE_SOUND_SPEED).toBeLessThan(0.1);
  });
});

describe("convection: invariants", () => {
  it("conserves mass to round-off", () => {
    const sim = createConvection({ ...SMALL, ratio: 3, amplitude: 0.05 });
    const m0 = sim.mass();
    sim.step(2000);
    expect(Math.abs(sim.mass() - m0) / m0).toBeLessThan(1e-12);
  });

  it("is deterministic for a fixed seed, and the seed matters", () => {
    const run = (seed: number) => {
      const s = createConvection({ ...SMALL, ratio: 2, seed });
      s.step(500);
      return s.temperature();
    };
    expect(run(42)).toEqual(run(42));
    expect(run(42)).not.toEqual(run(43));
  });

  it("reset(seed) reproduces a fresh run", () => {
    const a = createConvection({ ...SMALL, ratio: 2, seed: 5 });
    a.step(300);
    a.reset(9);
    expect(a.steps).toBe(0);
    a.step(200);
    const b = createConvection({ ...SMALL, ratio: 2, seed: 9 });
    b.step(200);
    expect(a.temperature()).toEqual(b.temperature());
  });

  it("perturb() adds a bounded disturbance, conserves mass and restarts growth above onset", () => {
    const sim = createConvection({ ...SMALL, ratio: 0.5, amplitude: 0, seed: 4 });
    sim.step(10);
    const before = sim.temperature();
    const m0 = sim.mass();
    sim.perturb(1e-3);
    const after = sim.temperature();
    let worst = 0;
    for (let i = 0; i < before.length; i++) worst = Math.max(worst, Math.abs(after[i] - before[i]));
    expect(worst).toBeGreaterThan(1e-4);
    expect(worst).toBeLessThanOrEqual(1e-3 + 1e-7);
    expect(sim.mass()).toBeCloseTo(m0, 10);
    // A layer left quiet below onset, then pushed above it, convects again.
    sim.setRatio(3);
    const r = runToSteady(sim, { maxSteps: 30 * diffusionTime(SMALL.ny) });
    expect(r.converged).toBe(true);
    expect(sim.nusselt()).toBeGreaterThan(1.5);
    expect(() => sim.perturb(-1)).toThrow(RangeError);
  });

  it("stays finite, bounded and low-Mach across the slider range, including abrupt jumps (default grid)", () => {
    const sim = createConvection({ ratio: RATIO_RANGE.min, amplitude: 0.05, seed: 2 });
    for (const r of [RATIO_RANGE.min, RATIO_RANGE.max, 1, RATIO_RANGE.max, RATIO_RANGE.min]) {
      sim.setRatio(r);
      expect(sim.ratio).toBe(r);
      sim.step(4000);
      const t = sim.temperature();
      let lo = Infinity;
      let hi = -Infinity;
      for (const v of t) {
        expect(Number.isFinite(v)).toBe(true);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      expect(lo).toBeGreaterThan(-0.01);
      expect(hi).toBeLessThan(1.01);
      expect(Number.isFinite(sim.nusselt())).toBe(true);
      expect(sim.maxSpeed() / LATTICE_SOUND_SPEED).toBeLessThan(0.1);
    }
  });

  it("a ratio change leaves no persistent lattice oscillation (checkerboard mode)", () => {
    const sim = createConvection({ ...SMALL, ratio: 0.3, amplitude: 0 });
    sim.step(100);
    sim.setRatio(0.9);
    sim.step(Math.round(3 * diffusionTime(SMALL.ny)));
    expect(sim.maxSpeed()).toBeLessThan(1e-9);
    expect(Math.abs(sim.nusselt() - 1)).toBeLessThan(1e-9);
  });

  it("changing the ratio keeps the field (the slider is live)", () => {
    const sim = createConvection({ ...SMALL, ratio: 2, seed: 1 });
    sim.step(1000);
    const before = sim.temperature();
    sim.setRatio(3);
    expect(sim.temperature()).toEqual(before);
    expect(sim.steps).toBe(1000);
  });

  it("returns field copies of the right size and layout", () => {
    const sim = createConvection({ ...SMALL });
    expect(sim.temperature()).toBeInstanceOf(Float32Array);
    expect(sim.temperature().length).toBe(SMALL.nx * SMALL.ny);
    expect(sim.velocity().length).toBe(2 * SMALL.nx * SMALL.ny);
    const out = new Float32Array(SMALL.nx * SMALL.ny);
    expect(sim.temperature(out)).toBe(out);
    // Row 0 is next to the hot plate.
    const t = sim.temperature();
    expect(t[0]).toBeGreaterThan(0.9);
    expect(t[(SMALL.ny - 1) * SMALL.nx]).toBeLessThan(0.1);
  });

  it("rejects invalid inputs", () => {
    expect(() => createConvection({ ratio: 0 })).toThrow(RangeError);
    expect(() => createConvection({ ratio: -1 })).toThrow(RangeError);
    expect(() => createConvection({ ratio: NaN })).toThrow(RangeError);
    expect(() => createConvection({ prandtl: 0 })).toThrow(RangeError);
    expect(() => createConvection({ prandtl: -0.7 })).toThrow(RangeError);
    expect(() => createConvection({ nx: 4 })).toThrow(RangeError);
    expect(() => createConvection({ ny: 3 })).toThrow(RangeError);
    expect(() => createConvection({ nx: 64.5 })).toThrow(RangeError);
    expect(() => createConvection({ amplitude: -1 })).toThrow(RangeError);
    expect(() => createConvection({ kappa: 0 })).toThrow(RangeError);
    const sim = createConvection({ ...SMALL });
    expect(() => sim.setRatio(0)).toThrow(RangeError);
    expect(() => sim.step(-1)).toThrow(RangeError);
  });
});

describe("convection: helpers", () => {
  it("mulberry32 is deterministic and in [0, 1)", () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    for (let i = 0; i < 1000; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("countCells counts rolls from sign changes of the vertical velocity at mid-height", () => {
    const nx = 32;
    const ny = 8;
    const uy = new Float32Array(nx * ny);
    expect(countCells(uy, nx, ny)).toBe(0);
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++)
        uy[y * nx + x] = 0.01 * Math.sin((2 * Math.PI * 2 * x) / nx + 0.3);
    expect(countCells(uy, nx, ny)).toBe(4);
  });
});

describe("convection: precomputed heat-flux curve (src/data/convection-curve.json)", () => {
  it("was generated at the shipped settings and is monotone", () => {
    expect(curve.resolution).toEqual({ nx: DEFAULT_NX, ny: DEFAULT_NY });
    expect(curve.pr).toBe(DEFAULT_PRANDTL);
    expect(curve.points.length).toBeGreaterThanOrEqual(12);
    for (const p of curve.points) {
      if (p.ratio < 1) expect(Math.abs(p.nu - 1)).toBeLessThan(0.01);
      else if (p.ratio > 1.2) expect(p.nu).toBeGreaterThan(1.05);
    }
    for (let i = 1; i < curve.points.length; i++) {
      expect(curve.points[i].ratio).toBeGreaterThan(curve.points[i - 1].ratio);
      expect(curve.points[i].nu).toBeGreaterThanOrEqual(curve.points[i - 1].nu - 1e-3);
    }
  });

  it("follows one branch: every convective point has the same number of rolls", () => {
    const rolls = curve.points.filter((p) => p.ratio > 1).map((p) => p.cells);
    expect(new Set(rolls)).toEqual(new Set([4]));
  });

  it("re-running the 2 Ra_c point from a fresh start reproduces the curve", () => {
    const p = curve.points.find((q) => q.ratio === 2);
    expect(p).toBeDefined();
    const sim = createConvection({ ratio: 2, prandtl: curve.pr, seed: curve.seed });
    runToSteady(sim, curve.steady);
    expect(sim.cellCount()).toBe(p!.cells);
    expect(Math.abs(sim.nusselt() - p!.nu)).toBeLessThan(1e-3);
  });
});

describe("convection: benchmark against steady-roll calculations", () => {
  it("Nu at Ra = 5000, Pr = 0.71, wavelength 2d, shipped depth is within 0.5% of Clever & Busse's 2.116 (via Fei et al. 2018, Table 1)", () => {
    // One roll pair in a box 2d wide fixes the wavelength at 2d, as in the benchmark.
    const ny = DEFAULT_NY; // ch2.mdx quotes the shipped resolution's accuracy
    const sim = createConvection({ nx: 2 * ny, ny, ratio: 5000 / RA_C, prandtl: 0.71, seed: 1 });
    const result = runToSteady(sim, { tolerance: 1e-5, maxSteps: 60 * diffusionTime(ny) });
    expect(result.converged).toBe(true);
    expect(sim.cellCount()).toBe(2);
    expect(Math.abs(sim.nusselt() / 2.116 - 1)).toBeLessThan(0.005);
  });
});
