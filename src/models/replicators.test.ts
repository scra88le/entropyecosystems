import { describe, expect, it } from "vitest";
import {
  DEFAULT_PARAMS,
  DEFAULT_POPULATION,
  MAX_POWER,
  R_BOUNDS,
  SOURCES,
  START_R_RANGE,
  createDensity,
  createPopulation,
  efficiency,
  expectedGeneration,
  expectedMeanTrajectory,
  generation,
  histogram,
  power,
  simulate,
  stats,
} from "./replicators";
import { mulberry32 } from "./random";

const SEEDS = [1, 2, 3, 7, 42, 2024];

/** Mean of a slice of an array. */
function meanOf(a: ArrayLike<number>, from: number, to: number): number {
  let s = 0;
  for (let i = from; i < to; i++) s += a[i];
  return s / (to - from);
}

describe("replicators: constants and defaults", () => {
  it("uses the illustrative defaults from the brief and the mock-up", () => {
    expect(DEFAULT_PARAMS).toEqual({ baseline: 0.005, mutation: 0.02 });
    expect(DEFAULT_POPULATION).toEqual({ n: 300, startR: 0.1, spread: 0.06, seed: 1 });
    expect(R_BOUNDS).toEqual({ min: 0.01, max: 0.99 });
    expect(START_R_RANGE).toEqual({ min: 0.02, max: 0.98 });
    expect(MAX_POWER).toBe(0.25);
  });

  it("names its sources", () => {
    expect(SOURCES).toEqual({ lotka: "lotka1922", review: "hall2023" });
  });
});

describe("replicators: trade-off", () => {
  it("η(r) = 1 − r and P(r) = r(1 − r), with P maximal (¼) at r = ½", () => {
    for (let i = 0; i <= 100; i++) {
      const r = i / 100;
      expect(efficiency(r)).toBeCloseTo(1 - r, 15);
      expect(power(r)).toBeCloseTo(r * (1 - r), 15);
      expect(power(r)).toBeLessThanOrEqual(MAX_POWER);
      expect(power(r)).toBeCloseTo(power(1 - r), 15);
    }
    expect(power(0.5)).toBe(0.25);
    expect(power(0)).toBe(0);
    expect(power(1)).toBe(0);
  });

  it("rejects r outside [0, 1] or non-finite", () => {
    for (const bad of [-0.01, 1.01, Number.NaN, Infinity]) {
      expect(() => power(bad)).toThrow(RangeError);
      expect(() => efficiency(bad)).toThrow(RangeError);
    }
  });
});

describe("replicators: CLAUDE.md anchor (mean r converges towards 0.5)", () => {
  const G = 400;

  it("from r = 0.1 and r = 0.9, mean r after 400 generations is within ±0.05 of 0.5", () => {
    for (const startR of [0.1, 0.9]) {
      for (const seed of SEEDS) {
        const { means } = simulate({ ...DEFAULT_POPULATION, startR, seed }, G);
        // Average the last 50 generations so one noisy generation does not decide the test.
        const late = meanOf(means, G - 49, G + 1);
        expect(Math.abs(late - 0.5)).toBeLessThan(0.05);
        expect(Math.abs(means[G] - 0.5)).toBeLessThan(0.05);
      }
    }
  });

  it("converges from every starting value on the slider", () => {
    for (const startR of [START_R_RANGE.min, 0.3, 0.5, 0.7, START_R_RANGE.max]) {
      const { means } = simulate({ ...DEFAULT_POPULATION, startR, seed: 11 }, G);
      expect(Math.abs(meanOf(means, G - 49, G + 1) - 0.5)).toBeLessThan(0.05);
    }
  });

  it("a 20-generation windowed mean approaches 0.5 monotonically until it is close", () => {
    const W = 20;
    for (const startR of [0.1, 0.9]) {
      for (const seed of SEEDS) {
        const { means } = simulate({ ...DEFAULT_POPULATION, startR, seed }, G);
        let prev = Math.abs(meanOf(means, 0, W) - 0.5);
        for (let k = W; k + W <= G + 1 && prev > 0.06; k += W) {
          const d = Math.abs(meanOf(means, k, k + W) - 0.5);
          expect(d).toBeLessThan(prev);
          prev = d;
        }
        expect(prev).toBeLessThanOrEqual(0.06);
      }
    }
  });

  it("deterministic analogue (infinite population) converges to 0.5 to 1e-6", () => {
    for (const startR of [0.1, 0.9, START_R_RANGE.min, START_R_RANGE.max, 0.35]) {
      // About 420 generations are needed from the slider's ends; 600 leaves a margin.
      const m = expectedMeanTrajectory(startR, 600);
      expect(Math.abs(m[m.length - 1] - 0.5)).toBeLessThan(1e-6);
    }
  });

  it("deterministic analogue: the mean moves towards 0.5 every generation", () => {
    for (const startR of [0.1, 0.9]) {
      const m = expectedMeanTrajectory(startR, 600);
      for (let i = 1; i < m.length; i++) {
        expect(Math.abs(m[i] - 0.5)).toBeLessThanOrEqual(Math.abs(m[i - 1] - 0.5) + 1e-15);
      }
    }
  });

  it("deterministic analogue: mirror-image starts give mirror-image means", () => {
    const a = expectedMeanTrajectory(0.1, 300);
    const b = expectedMeanTrajectory(0.9, 300);
    for (let i = 0; i < a.length; i++) expect(a[i] + b[i]).toBeCloseTo(1, 10);
  });

  it("the stochastic mean tracks the deterministic analogue early on (seed-averaged)", () => {
    const G0 = 60;
    const det = expectedMeanTrajectory(0.1, G0);
    let avg = 0;
    for (const seed of SEEDS) avg += simulate({ ...DEFAULT_POPULATION, seed }, G0).means[G0];
    avg /= SEEDS.length;
    expect(Math.abs(avg - det[G0])).toBeLessThan(0.05);
  });
});

describe("replicators: expected (mean-field) generation", () => {
  it("conserves total density and keeps it non-negative", () => {
    let d = createDensity(0.1);
    for (let g = 0; g < 200; g++) {
      d = expectedGeneration(d);
      let s = 0;
      let lowest = Infinity;
      for (const v of d.p) {
        lowest = Math.min(lowest, v);
        s += v;
      }
      expect(lowest).toBeGreaterThanOrEqual(0);
      expect(s).toBeCloseTo(1, 12);
    }
  });

  it("with no mutation and no baseline, the next mean is E[r·P]/E[P] (fitness-proportional)", () => {
    const d = createDensity(0.2, { spread: 0.1 });
    const next = expectedGeneration(d, { baseline: 0, mutation: 0 });
    let num = 0;
    let den = 0;
    let m1 = 0;
    for (let i = 0; i < d.r.length; i++) {
      const w = power(d.r[i]) * d.p[i];
      num += d.r[i] * w;
      den += w;
    }
    for (let i = 0; i < d.r.length; i++) m1 += d.r[i] * next.p[i];
    expect(m1).toBeCloseTo(num / den, 12);
  });
});

describe("replicators: Wright–Fisher generation", () => {
  it("is deterministic for a given seed and differs between seeds", () => {
    const a = simulate({ ...DEFAULT_POPULATION, seed: 5 }, 50);
    const b = simulate({ ...DEFAULT_POPULATION, seed: 5 }, 50);
    const c = simulate({ ...DEFAULT_POPULATION, seed: 6 }, 50);
    expect(Array.from(a.pop)).toEqual(Array.from(b.pop));
    expect(Array.from(a.means)).toEqual(Array.from(b.means));
    expect(Array.from(a.pop)).not.toEqual(Array.from(c.pop));
  });

  it("is pure given rand: same input and same rand sequence give the same output", () => {
    const pop = createPopulation({ ...DEFAULT_POPULATION });
    const copy = Float64Array.from(pop);
    const x = generation(pop, mulberry32(9));
    const y = generation(pop, mulberry32(9));
    expect(Array.from(x)).toEqual(Array.from(y));
    expect(Array.from(pop)).toEqual(Array.from(copy)); // input not mutated
    expect(x).not.toBe(pop);
  });

  it("keeps the population size and every r within [0.01, 0.99], even at the extremes", () => {
    for (const startR of [R_BOUNDS.min, START_R_RANGE.min, 0.5, START_R_RANGE.max, R_BOUNDS.max]) {
      const rand = mulberry32(3);
      let pop = createPopulation({ ...DEFAULT_POPULATION, startR, rand });
      let lo = Infinity;
      let hi = -Infinity;
      for (let g = 0; g < 200; g++) {
        pop = generation(pop, rand, { baseline: 0.005, mutation: 0.2 });
        expect(pop.length).toBe(DEFAULT_POPULATION.n);
        for (const r of pop) {
          lo = Math.min(lo, r);
          hi = Math.max(hi, r);
        }
      }
      expect(lo).toBeGreaterThanOrEqual(R_BOUNDS.min);
      expect(hi).toBeLessThanOrEqual(R_BOUNDS.max);
    }
  });

  it("without mutation, offspring are copies of parents", () => {
    const pop = createPopulation({ ...DEFAULT_POPULATION, spread: 0.3 });
    const parents = new Set(pop);
    const next = generation(pop, mulberry32(1), { ...DEFAULT_PARAMS, mutation: 0 });
    for (const r of next) expect(parents.has(r)).toBe(true);
  });

  it("selects parents in proportion to P(r) + baseline", () => {
    // Two types: r = 0.5 (weight 0.255) and r = 0.1 (weight 0.095), half each.
    const n = 20_000;
    const pop = new Float64Array(n);
    for (let i = 0; i < n; i++) pop[i] = i % 2 ? 0.5 : 0.1;
    const next = generation(pop, mulberry32(4), { baseline: 0.005, mutation: 0 });
    let fast = 0;
    for (const r of next) if (r === 0.5) fast++;
    const expected = 0.255 / (0.255 + 0.095);
    expect(Math.abs(fast / n - expected)).toBeLessThan(0.01);
  });

  it("without mutation, a population of one type at the edge reproduces itself", () => {
    const pop = new Float64Array(50).fill(R_BOUNDS.min);
    const next = generation(pop, mulberry32(1), { baseline: 0, mutation: 0 });
    expect(Array.from(next)).toEqual(Array.from(pop));
  });
});

describe("replicators: population, stats and histogram", () => {
  it("createPopulation spreads r uniformly over startR ± spread/2, clamped", () => {
    const pop = createPopulation({ n: 5000, startR: 0.5, spread: 0.06, seed: 1 });
    expect(pop.length).toBe(5000);
    let lo = Infinity;
    let hi = -Infinity;
    for (const r of pop) {
      lo = Math.min(lo, r);
      hi = Math.max(hi, r);
    }
    expect(lo).toBeGreaterThanOrEqual(0.47);
    expect(hi).toBeLessThanOrEqual(0.53);
    expect(lo).toBeLessThan(0.471);
    expect(hi).toBeGreaterThan(0.529);
    expect(stats(pop).meanR).toBeCloseTo(0.5, 2);

    const edge = createPopulation({ n: 1000, startR: 0.02, spread: 0.06, seed: 1 });
    for (const r of edge) expect(r).toBeGreaterThanOrEqual(R_BOUNDS.min);
    expect(edge.filter((r) => r === R_BOUNDS.min).length).toBeGreaterThan(0);
  });

  it("stats: mean r, mean η = 1 − mean r, mean power and its share of the maximum", () => {
    const pop = Float64Array.from([0.2, 0.4, 0.6, 0.8]);
    const s = stats(pop);
    expect(s.meanR).toBeCloseTo(0.5, 15);
    expect(s.meanEta).toBeCloseTo(0.5, 15);
    expect(s.meanPower).toBeCloseTo((0.16 + 0.24 + 0.24 + 0.16) / 4, 15);
    expect(s.powerShare).toBeCloseTo(s.meanPower / 0.25, 15);
    expect(stats(Float64Array.from([0.5, 0.5])).powerShare).toBe(1);
  });

  it("powerShare never exceeds 1 during a run", () => {
    const rand = mulberry32(8);
    let pop = createPopulation({ ...DEFAULT_POPULATION, startR: 0.45, rand });
    for (let g = 0; g < 200; g++) {
      pop = generation(pop, rand);
      const s = stats(pop);
      expect(s.powerShare).toBeLessThanOrEqual(1);
      expect(s.powerShare).toBeGreaterThan(0);
    }
  });

  it("histogram counts every member once over [0, 1]", () => {
    const pop = Float64Array.from([0.01, 0.024, 0.025, 0.5, 0.99, 0.99]);
    const h = histogram(pop, 40);
    expect(h.length).toBe(40);
    expect(h.reduce((a, b) => a + b, 0)).toBe(6);
    expect(h[0]).toBe(2);
    expect(h[1]).toBe(1);
    expect(h[20]).toBe(1);
    expect(h[39]).toBe(2);
  });
});

describe("replicators: invalid inputs", () => {
  it("rejects bad population options", () => {
    expect(() => createPopulation({ ...DEFAULT_POPULATION, n: 0 })).toThrow(RangeError);
    expect(() => createPopulation({ ...DEFAULT_POPULATION, n: 2.5 })).toThrow(RangeError);
    expect(() => createPopulation({ ...DEFAULT_POPULATION, startR: 0 })).toThrow(RangeError);
    expect(() => createPopulation({ ...DEFAULT_POPULATION, startR: 1 })).toThrow(RangeError);
    expect(() => createPopulation({ ...DEFAULT_POPULATION, startR: Number.NaN })).toThrow(
      RangeError,
    );
    expect(() => createPopulation({ ...DEFAULT_POPULATION, spread: -0.1 })).toThrow(RangeError);
  });

  it("rejects bad parameters and populations", () => {
    const pop = createPopulation({ ...DEFAULT_POPULATION });
    const rand = mulberry32(1);
    for (const bad of [-0.001, Number.NaN, Infinity]) {
      expect(() => generation(pop, rand, { ...DEFAULT_PARAMS, baseline: bad })).toThrow(RangeError);
      expect(() => generation(pop, rand, { ...DEFAULT_PARAMS, mutation: bad })).toThrow(RangeError);
    }
    expect(() => generation(new Float64Array(0), rand)).toThrow(RangeError);
    expect(() => generation(Float64Array.from([0.5, 1.2]), rand)).toThrow(RangeError);
    expect(() => generation(Float64Array.from([0.5, Number.NaN]), rand)).toThrow(RangeError);
    expect(() => stats(new Float64Array(0))).toThrow(RangeError);
    expect(() => histogram(pop, 0)).toThrow(RangeError);
    expect(() => simulate({ ...DEFAULT_POPULATION }, -1)).toThrow(RangeError);
    expect(() => expectedMeanTrajectory(0.1, 1.5)).toThrow(RangeError);
    expect(() => createDensity(0.1, { gridStep: 0 })).toThrow(RangeError);
  });
});
