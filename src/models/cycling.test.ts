import { describe, expect, it } from "vitest";
import {
  DEFAULT_DT,
  DEFAULT_PARAMS,
  DEFAULT_STATE,
  D_RANGE,
  SOURCES,
  type CyclingParams,
  type CyclingState,
  derivatives,
  simulate,
  steadyState,
  step,
  throughput,
  total,
} from "./cycling";

/** Evenly spaced samples from a to b inclusive. */
function linspace(a: number, b: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
}

/** Integrate for a model time t with step dt; returns the final state. */
function run(state: CyclingState, params: CyclingParams, dt: number, t: number): CyclingState {
  let s = state;
  const n = Math.round(t / dt);
  for (let i = 0; i < n; i++) s = step(s, params, dt);
  return s;
}

const STARTS: CyclingState[] = [
  DEFAULT_STATE,
  { N: 0.98, B: 0.01, D: 0.01 },
  { N: 0.05, B: 0.05, D: 0.9 },
  { N: 0.1, B: 0.8, D: 0.1 },
  { N: 1 / 3, B: 1 / 3, D: 1 / 3 },
];

describe("cycling: constants and defaults", () => {
  it("uses the illustrative defaults from CLAUDE.md and the mock-up", () => {
    expect(DEFAULT_PARAMS).toEqual({ u: 3, m: 0.3, d: 0.3 });
    expect(DEFAULT_STATE).toEqual({ N: 0.6, B: 0.2, D: 0.2 });
    expect(D_RANGE).toEqual({ min: 0, max: 1 });
    expect(total(DEFAULT_STATE)).toBeCloseTo(1, 15);
    expect(DEFAULT_DT).toBeGreaterThan(0);
  });

  it("names its sources", () => {
    expect(SOURCES.cyclingTheorem).toEqual(["morowitz1968", "morowitz1974"]);
    expect(SOURCES.review).toBe("nielsen2020");
  });
});

describe("cycling: CLAUDE.md anchors", () => {
  it("N + B + D is conserved to ≤ 1e-12 over long runs, for every start and d", () => {
    for (const s0 of STARTS) {
      for (const d of [0, 0.05, 0.3, 1]) {
        const p = { ...DEFAULT_PARAMS, d };
        const t0 = total(s0);
        let s = s0;
        let worst = 0;
        for (let i = 0; i < 100_000; i++) {
          s = step(s, p, DEFAULT_DT);
          worst = Math.max(worst, Math.abs(total(s) - t0));
        }
        expect(worst).toBeLessThanOrEqual(1e-12);
      }
    }
  });

  it("derivatives sum to zero (no matter enters or leaves)", () => {
    for (const s of STARTS) {
      for (const d of linspace(0, 1, 11)) {
        const r = derivatives(s, { ...DEFAULT_PARAMS, d });
        expect(Math.abs(r.N + r.B + r.D)).toBeLessThan(1e-15);
      }
    }
  });

  it("u = 3, m = 0.3, d = 0.3: analytic steady state is N = 0.1, B = D = 0.45", () => {
    const s = steadyState({ u: 3, m: 0.3, d: 0.3 });
    expect(s.N).toBeCloseTo(0.1, 14);
    expect(s.B).toBeCloseTo(0.45, 14);
    expect(s.D).toBeCloseTo(0.45, 14);
    expect(throughput(s, DEFAULT_PARAMS)).toBeCloseTo(0.135, 14);
  });

  it("u = 3, m = 0.3, d = 0.3: integration from several starts reaches the same state", () => {
    for (const s0 of STARTS) {
      const s = run(s0, DEFAULT_PARAMS, DEFAULT_DT, 400);
      expect(Math.abs(s.N - 0.1)).toBeLessThan(1e-6);
      expect(Math.abs(s.B - 0.45)).toBeLessThan(1e-6);
      expect(Math.abs(s.D - 0.45)).toBeLessThan(1e-6);
    }
  });

  it("the analytic steady state is a fixed point for every d in (0, 1]", () => {
    for (const d of linspace(0.01, 1, 100)) {
      const p = { ...DEFAULT_PARAMS, d };
      const r = derivatives(steadyState(p), p);
      expect(Math.abs(r.N) + Math.abs(r.B) + Math.abs(r.D)).toBeLessThan(1e-15);
    }
  });

  it("d = 0: throughput decays towards zero, monotonically after the transient", () => {
    const p = { ...DEFAULT_PARAMS, d: 0 };
    for (const s0 of [DEFAULT_STATE, steadyState(DEFAULT_PARAMS)]) {
      const states = simulate(s0, p, DEFAULT_DT, 10_000); // 200 model time units
      const U = states.map((s) => throughput(s, p));
      // Once uN < m (N below m/u), N can only fall, so uptake can only fall.
      const k = states.findIndex((s) => p.u * s.N < p.m);
      expect(k).toBeGreaterThanOrEqual(0);
      for (let i = k + 1; i < U.length; i++) expect(U[i]).toBeLessThan(U[i - 1]);
      expect(U[U.length - 1]).toBeLessThan(1e-3 * U[0]);
      // Matter ends in detritus (bar a small residual of unused nutrients).
      const last = states[states.length - 1];
      expect(last.B).toBeLessThan(1e-4);
      expect(last.D).toBeGreaterThan(0.999 * total(s0));
    }
  });
});

describe("cycling: steadyState", () => {
  it("scales with the total stock", () => {
    const s = steadyState(DEFAULT_PARAMS, { N: 1.2, B: 0.4, D: 0.4 });
    expect(s.N).toBeCloseTo(0.1, 14);
    expect(s.B).toBeCloseTo(0.95, 14);
    expect(s.D).toBeCloseTo(0.95, 14);
    expect(total(s)).toBeCloseTo(2, 14);
  });

  it("follows N* = m/u, B* = (1 − N*) d/(m + d), D* = (1 − N*) m/(m + d)", () => {
    for (const d of linspace(0.01, 1, 25)) {
      for (const u of [0.5, 1, 3, 10]) {
        const m = 0.3;
        const s = steadyState({ u, m, d });
        const n = m / u;
        expect(s.N).toBeCloseTo(n, 14);
        expect(s.B).toBeCloseTo(((1 - n) * d) / (m + d), 14);
        expect(s.D).toBeCloseTo(((1 - n) * m) / (m + d), 14);
      }
    }
  });

  it("steady throughput rises with d and is zero at d = 0", () => {
    let prev = -Infinity;
    for (const d of linspace(0.01, 1, 100)) {
      const p = { ...DEFAULT_PARAMS, d };
      const U = throughput(steadyState(p), p);
      expect(U).toBeGreaterThan(prev);
      prev = U;
    }
    const p0 = { ...DEFAULT_PARAMS, d: 0 };
    expect(throughput(steadyState(p0), p0)).toBe(0);
  });

  it("u ≤ m (per unit stock): biomass dies out and all matter returns to nutrients", () => {
    const p = { u: 0.25, m: 0.3, d: 0.3 };
    const s = steadyState(p);
    expect(s).toEqual({ N: 1, B: 0, D: 0 });
    const r = run(DEFAULT_STATE, p, DEFAULT_DT, 1500);
    expect(r.B).toBeLessThan(1e-9);
    expect(Math.abs(r.N - 1)).toBeLessThan(1e-6);
  });

  it("no biomass at the start: none ever grows", () => {
    const s0 = { N: 0.5, B: 0, D: 0.5 };
    expect(steadyState(DEFAULT_PARAMS, s0)).toEqual({ N: 1, B: 0, D: 0 });
    const r = run(s0, DEFAULT_PARAMS, DEFAULT_DT, 200);
    expect(r.B).toBe(0);
  });

  it("d = 0: matches the long-time limit of integration (final-size relation)", () => {
    const p = { ...DEFAULT_PARAMS, d: 0 };
    for (const s0 of STARTS) {
      const a = steadyState(p, s0);
      const r = run(s0, p, DEFAULT_DT, 600);
      expect(a.B).toBe(0);
      expect(Math.abs(a.N - r.N)).toBeLessThan(1e-9);
      expect(Math.abs(a.D - r.D)).toBeLessThan(1e-9);
      expect(total(a)).toBeCloseTo(total(s0), 14);
      // Without decomposition nutrients can only be used up and detritus can only pile up.
      expect(a.N).toBeLessThan(s0.N);
      expect(a.D).toBeGreaterThan(s0.D);
    }
  });

  it("d = 0 from the defaults leaves a residual of about 2e-4 in nutrients", () => {
    const s = steadyState({ ...DEFAULT_PARAMS, d: 0 });
    expect(s.N).toBeGreaterThan(1e-4);
    expect(s.N).toBeLessThan(3e-4);
  });

  it("needs u > 0 and m > 0", () => {
    expect(() => steadyState({ u: 0, m: 0.3, d: 0.3 })).toThrow(RangeError);
    expect(() => steadyState({ u: 3, m: 0, d: 0.3 })).toThrow(RangeError);
  });
});

describe("cycling: integrator", () => {
  it("no stock ever goes negative over the slider range", () => {
    for (const s0 of [...STARTS, { N: 1, B: 1e-9, D: 0 }, { N: 0, B: 0.5, D: 0.5 }]) {
      for (const d of linspace(D_RANGE.min, D_RANGE.max, 11)) {
        const states = simulate(s0, { ...DEFAULT_PARAMS, d }, DEFAULT_DT, 20_000);
        let lowest = Infinity;
        for (const s of states) lowest = Math.min(lowest, s.N, s.B, s.D);
        expect(lowest).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("RK4 converges at fourth order in dt", () => {
    const T = 10;
    const ref = run(DEFAULT_STATE, DEFAULT_PARAMS, 0.1 / 64, T);
    const err = (dt: number) => {
      const s = run(DEFAULT_STATE, DEFAULT_PARAMS, dt, T);
      return Math.abs(s.N - ref.N) + Math.abs(s.B - ref.B) + Math.abs(s.D - ref.D);
    };
    const e1 = err(0.1);
    const e2 = err(0.05);
    const ratio = e1 / e2;
    expect(ratio).toBeGreaterThan(12);
    expect(ratio).toBeLessThan(20);
    // The view's step is accurate to well under a part in a million over this window.
    expect(err(DEFAULT_DT)).toBeLessThan(1e-6);
  });

  it("simulate returns steps + 1 states (start included), optionally thinned", () => {
    const a = simulate(DEFAULT_STATE, DEFAULT_PARAMS, DEFAULT_DT, 10);
    expect(a).toHaveLength(11);
    expect(a[0]).toEqual(DEFAULT_STATE);
    expect(a[10]).toEqual(run(DEFAULT_STATE, DEFAULT_PARAMS, DEFAULT_DT, 10 * DEFAULT_DT));
    const b = simulate(DEFAULT_STATE, DEFAULT_PARAMS, DEFAULT_DT, 10, 5);
    expect(b).toHaveLength(3);
    expect(b[2]).toEqual(a[10]);
  });

  it("does not mutate its input", () => {
    const s = { ...DEFAULT_STATE };
    step(s, DEFAULT_PARAMS, DEFAULT_DT);
    simulate(s, DEFAULT_PARAMS, DEFAULT_DT, 5);
    expect(s).toEqual(DEFAULT_STATE);
  });

  it("throughput is u N B", () => {
    expect(throughput(DEFAULT_STATE, DEFAULT_PARAMS)).toBeCloseTo(3 * 0.6 * 0.2, 15);
  });
});

describe("cycling: invalid inputs", () => {
  const p = DEFAULT_PARAMS;
  const s = DEFAULT_STATE;
  it("rejects negative or non-finite rates", () => {
    for (const bad of [-0.1, Number.NaN, Infinity]) {
      expect(() => derivatives(s, { ...p, u: bad })).toThrow(RangeError);
      expect(() => step(s, { ...p, m: bad }, DEFAULT_DT)).toThrow(RangeError);
      expect(() => throughput(s, { ...p, d: bad })).toThrow(RangeError);
      expect(() => steadyState({ ...p, d: bad })).toThrow(RangeError);
    }
  });

  it("rejects negative or non-finite stocks", () => {
    for (const bad of [-1e-6, Number.NaN, -Infinity, Infinity]) {
      expect(() => derivatives({ ...s, N: bad }, p)).toThrow(RangeError);
      expect(() => step({ ...s, B: bad }, p, DEFAULT_DT)).toThrow(RangeError);
      expect(() => steadyState(p, { ...s, D: bad })).toThrow(RangeError);
    }
  });

  it("rejects a non-positive or non-finite time step and bad step counts", () => {
    for (const bad of [0, -0.01, Number.NaN, Infinity]) {
      expect(() => step(s, p, bad)).toThrow(RangeError);
      expect(() => simulate(s, p, bad, 10)).toThrow(RangeError);
    }
    expect(() => simulate(s, p, DEFAULT_DT, -1)).toThrow(RangeError);
    expect(() => simulate(s, p, DEFAULT_DT, 1.5)).toThrow(RangeError);
    expect(() => simulate(s, p, DEFAULT_DT, 10, 0)).toThrow(RangeError);
  });
});
