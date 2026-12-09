/**
 * Ch 3 · Link 4: competing replicators are selected for power capture (Lotka).
 *
 * A population of N asexual replicators shares one energy gradient. Each has an uptake
 * rate r: how fast it draws on the gradient. Faster uptake wastes more, so the share of the
 * captured energy turned into offspring (the efficiency η) falls as r rises. The useful
 * power, r η, peaks at an intermediate rate. If fitness is proportional to useful power
 * (Lotka's maximum energy flux, lotka1922, sharpened by Odum and Pinkerton's speed–efficiency
 * trade-off; both reviewed in hall2023), selection drives the population away from slow, thrifty uptake and away
 * from fast, wasteful uptake, towards the maximum-power point.
 *
 * Assumptions (the model's whole content; both are stated on the page)
 *   - The trade-off η(r) = 1 − r is an ASSUMED, ILLUSTRATIVE form, chosen because it is the
 *     simplest one with a single interior maximum of power. It is not derived or fitted.
 *   - Fitness ∝ useful power is the KEY ASSUMPTION (Lotka; Odum and Pinkerton). The model shows what follows
 *     if it holds; it does not test whether it holds.
 *
 * Units: none. r and η are dimensionless; power is a share of the gradient's available power
 * (arbitrary units, maximum ¼); time is counted in generations. SI units do not apply.
 *
 * Equations
 *   Efficiency                 η(r) = 1 − r
 *   Useful power               P(r) = r η(r) = r (1 − r)        maximum ¼ at r = ½
 *   Fitness (relative weight)  w(r) = P(r) + b
 *   Wright–Fisher generation   N parents drawn with replacement, Pr(parent i) = wᵢ / Σ w;
 *                              each offspring r' = clamp(r_parent + U(−m, m), r_min, r_max)
 *
 * Parameters (all dimensionless and illustrative)
 *   N        population size, 300                          illustrative (mock-up)
 *   r        uptake rate, bounded to [0.01, 0.99]           illustrative
 *   startR   starting rate, slider [0.02, 0.98], 0.1        illustrative (mock-up)
 *   spread   width of the starting spread, 0.06             illustrative (mock-up)
 *   b        baseline fitness, 0.005                        illustrative (mock-up): keeps
 *            populations at the extremes reproducing, so a run never stalls
 *   m        mutation half-width, 0.02                      illustrative (mock-up)
 *
 * Invariants (tested in replicators.test.ts)
 *   - Population size is fixed; every r stays in [0.01, 0.99].
 *   - powerShare = mean P / ¼ ≤ 1.
 *   - Anchor (CLAUDE.md): the population mean of r converges towards 0.5 from any start.
 *     P, the mutation kernel and the bounds are all symmetric about ½, so the stationary
 *     distribution of the infinite-population (mean-field) recursion is symmetric about ½ and
 *     its mean is exactly ½; expectedMeanTrajectory iterates that recursion on a fine grid
 *     and reaches ½ to 10⁻⁶. The finite population fluctuates around it (genetic drift).
 *   - Same seed, same run.
 *
 * Simplifications
 *   - Asexual reproduction; one heritable trait; fixed population size (no growth or decline).
 *   - One shared, constant gradient; no depletion of the gradient by the population.
 *   - No costs of persistence (maintenance, repair) beyond what the trade-off implies.
 *   - No ecology: no space, no predators, no niches, no frequency dependence.
 *   - Non-overlapping generations (Wright–Fisher).
 *
 * Randomness: mulberry32 (./random), seeded, so every run is reproducible.
 */

import { mulberry32 } from "./random";

/** Selection and mutation parameters (dimensionless, illustrative). */
export interface ReplicatorParams {
  /** baseline fitness b added to P(r), dimensionless (≥ 0); illustrative */
  baseline: number;
  /** mutation half-width m: offspring r' = r + U(−m, m), dimensionless (≥ 0); illustrative */
  mutation: number;
}

/** Options for a starting population. */
export interface PopulationOptions {
  /** population size N, a count (integer ≥ 1) */
  n: number;
  /** centre of the starting spread of uptake rates, dimensionless, in [0.01, 0.99] */
  startR: number;
  /** full width of the uniform starting spread, dimensionless (≥ 0) */
  spread: number;
  /** seed for mulberry32 (ignored when `rand` is given) */
  seed?: number;
  /** a random source in [0, 1) to draw from instead of a fresh seeded one */
  rand?: () => number;
}

/** Summary of a population. All values dimensionless. */
export interface PopulationStats {
  /** mean uptake rate r */
  meanR: number;
  /** mean efficiency η = 1 − mean r */
  meanEta: number;
  /** mean useful power, mean of r (1 − r), as a share of the gradient's power (max ¼) */
  meanPower: number;
  /** mean power ÷ the maximum ¼ (≤ 1) */
  powerShare: number;
}

/** Default selection and mutation parameters (illustrative, from the mock-up). */
export const DEFAULT_PARAMS: Readonly<ReplicatorParams> = Object.freeze({
  baseline: 0.005,
  mutation: 0.02,
});

/** Default starting population (illustrative, from the mock-up). */
export const DEFAULT_POPULATION: Readonly<Required<Omit<PopulationOptions, "rand">>> =
  Object.freeze({ n: 300, startR: 0.1, spread: 0.06, seed: 1 });

/** Bounds on every uptake rate r, dimensionless (illustrative). */
export const R_BOUNDS = { min: 0.01, max: 0.99 } as const;

/** Slider range for the starting uptake rate, dimensionless (illustrative). */
export const START_R_RANGE = { min: 0.02, max: 0.98 } as const;

/** Largest useful power, P(½) = ¼ (share of the gradient's power). */
export const MAX_POWER = 0.25;

/** Source keys (into src/data/sources.json). */
export const SOURCES = { lotka: "lotka1922", review: "hall2023" } as const;

// ---- Validation -----------------------------------------------------------------------------

function checkUnit(r: number, name = "r"): void {
  if (!Number.isFinite(r) || r < 0 || r > 1) {
    throw new RangeError(`${name} must be a finite number in [0, 1], got ${r}`);
  }
}

function checkParams({ baseline, mutation }: ReplicatorParams): void {
  if (!Number.isFinite(baseline) || baseline < 0) {
    throw new RangeError(`baseline must be a finite number ≥ 0, got ${baseline}`);
  }
  if (!Number.isFinite(mutation) || mutation < 0) {
    throw new RangeError(`mutation must be a finite number ≥ 0, got ${mutation}`);
  }
}

function checkPopulation(pop: ArrayLike<number>): void {
  if (pop.length < 1) throw new RangeError("population must not be empty");
  for (let i = 0; i < pop.length; i++) {
    const r = pop[i];
    if (!(r >= R_BOUNDS.min && r <= R_BOUNDS.max)) {
      throw new RangeError(`uptake rate ${i} must be in [0.01, 0.99], got ${r}`);
    }
  }
}

function checkCount(v: number, name: string, min: number): void {
  if (!Number.isInteger(v) || v < min) {
    throw new RangeError(`${name} must be an integer ≥ ${min}, got ${v}`);
  }
}

function checkStartR(startR: number): void {
  if (!(startR >= R_BOUNDS.min && startR <= R_BOUNDS.max)) {
    throw new RangeError(`startR must be in [0.01, 0.99], got ${startR}`);
  }
}

function checkSpread(spread: number): void {
  if (!Number.isFinite(spread) || spread < 0) {
    throw new RangeError(`spread must be a finite number ≥ 0, got ${spread}`);
  }
}

const clampR = (r: number) => Math.min(R_BOUNDS.max, Math.max(R_BOUNDS.min, r));

// ---- Trade-off ------------------------------------------------------------------------------

/** Efficiency η(r) = 1 − r, dimensionless (assumed, illustrative trade-off). */
export function efficiency(r: number): number {
  checkUnit(r);
  return 1 - r;
}

/** Captured power P(r) = r (1 − r), share of the gradient's power (dimensionless, max ¼). */
export function power(r: number): number {
  checkUnit(r);
  return r * (1 - r);
}

// ---- Stochastic population ------------------------------------------------------------------

/**
 * A starting population: n uptake rates drawn uniformly from startR ± spread/2, clamped to
 * [0.01, 0.99]. Uses `rand` if given, else mulberry32(seed) (default seed 1).
 */
export function createPopulation(opts: PopulationOptions): Float64Array {
  const { n, startR, spread } = opts;
  checkCount(n, "n", 1);
  checkStartR(startR);
  checkSpread(spread);
  const rand = opts.rand ?? mulberry32(opts.seed ?? 1);
  const pop = new Float64Array(n);
  for (let i = 0; i < n; i++) pop[i] = clampR(startR + (rand() - 0.5) * spread);
  return pop;
}

/**
 * One Wright–Fisher generation. Draws pop.length parents with replacement, each with
 * probability ∝ P(r) + baseline, and gives each offspring r' = clamp(r + U(−m, m)).
 * Pure given `rand`: the input is not changed and a new array is returned.
 */
export function generation(
  pop: Float64Array,
  rand: () => number,
  params: ReplicatorParams = DEFAULT_PARAMS,
): Float64Array {
  checkPopulation(pop);
  checkParams(params);
  const n = pop.length;
  const { baseline, mutation } = params;
  // Cumulative weights; parents found by binary search (O(N log N) per generation).
  const cum = new Float64Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const r = pop[i];
    total += r * (1 - r) + baseline;
    cum[i] = total;
  }
  const next = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    const u = rand() * total;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cum[mid] > u) hi = mid;
      else lo = mid + 1;
    }
    const r = pop[lo];
    next[j] = mutation > 0 ? clampR(r + (2 * rand() - 1) * mutation) : r;
  }
  return next;
}

/** Mean r, mean η, mean useful power and its share of the maximum (all dimensionless). */
export function stats(pop: ArrayLike<number>): PopulationStats {
  if (pop.length < 1) throw new RangeError("population must not be empty");
  let sr = 0;
  let sp = 0;
  for (let i = 0; i < pop.length; i++) {
    const r = pop[i];
    sr += r;
    sp += r * (1 - r);
  }
  const meanR = sr / pop.length;
  const meanPower = sp / pop.length;
  return { meanR, meanEta: 1 - meanR, meanPower, powerShare: meanPower / MAX_POWER };
}

/** Counts of r in `bins` equal bins over [0, 1] (r = 1 falls in the last bin). */
export function histogram(pop: ArrayLike<number>, bins: number): number[] {
  checkCount(bins, "bins", 1);
  const h = new Array<number>(bins).fill(0);
  for (let i = 0; i < pop.length; i++) {
    const k = Math.min(bins - 1, Math.max(0, Math.floor(pop[i] * bins)));
    h[k]++;
  }
  return h;
}

/**
 * Run `generations` generations from a fresh population. One mulberry32(seed) stream makes
 * the starting population and then drives every generation. Returns the final population and
 * the mean r of each generation (index 0 is the start; length generations + 1).
 */
export function simulate(
  opts: PopulationOptions,
  generations: number,
  params: ReplicatorParams = DEFAULT_PARAMS,
): { pop: Float64Array; means: Float64Array } {
  checkCount(generations, "generations", 0);
  checkParams(params);
  const rand = opts.rand ?? mulberry32(opts.seed ?? 1);
  let pop = createPopulation({ ...opts, rand });
  const means = new Float64Array(generations + 1);
  means[0] = stats(pop).meanR;
  for (let g = 1; g <= generations; g++) {
    pop = generation(pop, rand, params);
    means[g] = stats(pop).meanR;
  }
  return { pop, means };
}

// ---- Deterministic (infinite-population) analogue -------------------------------------------

/** A density of uptake rates on an evenly spaced grid over [0.01, 0.99]. */
export interface Density {
  /** grid of uptake rates, dimensionless */
  r: Float64Array;
  /** share of the population at each grid point (sums to 1) */
  p: Float64Array;
}

/** Default grid spacing for the mean-field density, dimensionless (m / 20 at the defaults). */
export const DEFAULT_GRID_STEP = 0.001;

/**
 * The infinite-population version of a starting population: uniform over startR ± spread/2
 * on a grid of spacing gridStep, with any part beyond the bounds piled onto the end points
 * (as clamping does). Index-based, so mirror-image starts give mirror-image densities.
 */
export function createDensity(
  startR: number,
  { spread = DEFAULT_POPULATION.spread, gridStep = DEFAULT_GRID_STEP } = {},
): Density {
  checkStartR(startR);
  checkSpread(spread);
  if (!Number.isFinite(gridStep) || gridStep <= 0 || gridStep > 0.1) {
    throw new RangeError(`gridStep must be in (0, 0.1], got ${gridStep}`);
  }
  const M = Math.round((R_BOUNDS.max - R_BOUNDS.min) / gridStep) + 1;
  const h = (R_BOUNDS.max - R_BOUNDS.min) / (M - 1);
  const r = new Float64Array(M);
  for (let i = 0; i < M; i++) r[i] = R_BOUNDS.min + i * h;
  const p = new Float64Array(M);
  const c = Math.round((startR - R_BOUNDS.min) / h);
  const k = Math.round(spread / 2 / h);
  for (let i = c - k; i <= c + k; i++) p[Math.min(M - 1, Math.max(0, i))] += 1;
  const s = 2 * k + 1;
  for (let i = 0; i < M; i++) p[i] /= s;
  return { r, p };
}

/**
 * One generation of the infinite-population (mean-field) recursion, the expectation of
 * `generation`: weight the density by fitness P(r) + baseline and renormalise (selection),
 * then convolve with the uniform mutation kernel U(−m, m), discretised with the trapezoid
 * rule and clamped at the bounds. Returns a new density on the same grid.
 */
export function expectedGeneration(d: Density, params: ReplicatorParams = DEFAULT_PARAMS): Density {
  checkParams(params);
  const { r, p } = d;
  const M = r.length;
  const h = M > 1 ? r[1] - r[0] : 1;
  // Selection.
  const sel = new Float64Array(M);
  let tot = 0;
  for (let i = 0; i < M; i++) {
    sel[i] = p[i] * (r[i] * (1 - r[i]) + params.baseline);
    tot += sel[i];
  }
  for (let i = 0; i < M; i++) sel[i] /= tot;
  // Mutation: kernel offsets −K…K, end weights halved; mass beyond a bound piles at the bound.
  const K = Math.round(params.mutation / h);
  if (K === 0) return { r, p: sel };
  const out = new Float64Array(M);
  const norm = 2 * K;
  for (let i = 0; i < M; i++) {
    const v = sel[i];
    if (v === 0) continue;
    for (let o = -K; o <= K; o++) {
      const wgt = (o === -K || o === K ? 0.5 : 1) / norm;
      out[Math.min(M - 1, Math.max(0, i + o))] += v * wgt;
    }
  }
  return { r, p: out };
}

/** Mean uptake rate of a density, dimensionless. */
export function densityMean({ r, p }: Density): number {
  let s = 0;
  for (let i = 0; i < r.length; i++) s += r[i] * p[i];
  return s;
}

/**
 * Mean r of the infinite-population recursion for each generation from startR (index 0 is
 * the start; length generations + 1). Deterministic: the expected course of the stochastic
 * run without genetic drift.
 */
export function expectedMeanTrajectory(
  startR: number,
  generations: number,
  params: ReplicatorParams = DEFAULT_PARAMS,
  opts: { spread?: number; gridStep?: number } = {},
): Float64Array {
  checkCount(generations, "generations", 0);
  let d = createDensity(startR, opts);
  const out = new Float64Array(generations + 1);
  out[0] = densityMean(d);
  for (let g = 1; g <= generations; g++) {
    d = expectedGeneration(d, params);
    out[g] = densityMean(d);
  }
  return out;
}
