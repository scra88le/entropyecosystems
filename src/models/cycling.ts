/**
 * Ch 4 · Link 5: matter must cycle (Morowitz).
 *
 * A three-box toy model of a materially closed ecosystem. A fixed stock of a limiting
 * nutrient sits in one of three boxes: free nutrients N, living biomass B and dead matter
 * (detritus) D. Energy enters only through uptake, so uptake stands in for the energy
 * captured. Morowitz's argument is that a steady energy flow through a materially closed
 * system needs matter to cycle (morowitz1968; morowitz1974). Earth as a materially
 * (quasi-)closed system: nielsen2020 §4.1. Here, cut the return path (decomposition) and
 * the nutrients pile up as detritus and the energy throughput falls towards zero.
 *
 * Units: none. All stocks are fractions of the total nutrient stock and all rates are per
 * unit model time; the model is a qualitative toy, so SI units do not apply. Every rate
 * constant is illustrative.
 *
 * Equations
 *   Uptake (the throughput)   U  = u N B
 *   Nutrients                 dN/dt = d D − U
 *   Biomass                   dB/dt = U − m B
 *   Detritus                  dD/dt = m B − d D
 *
 * State (dimensionless, ≥ 0)
 *   N  free nutrients, default 0.6        illustrative (mock-up start)
 *   B  biomass, default 0.2               illustrative
 *   D  detritus, default 0.2              illustrative
 *
 * Parameters (per unit model time, ≥ 0)
 *   u  uptake rate constant, default 3    illustrative
 *   m  mortality rate, default 0.3        illustrative
 *   d  decomposition rate, default 0.3    illustrative; slider range [0, 1] illustrative
 *
 * Invariants (tested in cycling.test.ts)
 *   - N + B + D = T is conserved: the derivatives sum to zero, and RK4 (a linear
 *     combination of derivative evaluations) keeps that to round-off.
 *   - Stocks stay ≥ 0.
 *   - Steady states (T = N + B + D, k = m/u):
 *       d > 0, uT > m, B > 0 at the start (coexistence):
 *         N* = k,  B* = (T − k) d/(m + d),  D* = (T − k) m/(m + d),
 *         steady throughput U* = m B*  (with u = 3, m = 0.3, d = 0.3, T = 1:
 *         N* = 0.1, B* = D* = 0.45, U* = 0.135).
 *       d > 0 and (uT ≤ m or no biomass at the start): biomass dies out (or never grows)
 *         and decomposition returns everything to nutrients: N = T, B = D = 0.
 *       d = 0: biomass dies out and matter piles up as detritus; uptake decays to zero.
 *         Not all nutrients are used: a small residual N∞ remains, set by the starting
 *         state through the final-size relation N∞ − k ln N∞ = N₀ + B₀ − k ln N₀ (from
 *         dB/dN = −1 + k/N), and D∞ = T − N∞. From the default start N∞ ≈ 2 × 10⁻⁴.
 *   - The equations are those of the SIRS epidemic model (N, B, D ↔ S, I, R), whose
 *     interior equilibrium is globally stable when uT > m; integration from several starts
 *     reaches the analytic state (tested).
 *
 * Simplifications
 *   - Three well-mixed boxes; no space, no seasons, no stoichiometry beyond one nutrient.
 *   - Uptake follows mass action (u N B): no saturation, no light limitation.
 *   - Decomposers are represented by a rate constant d, not as a population of their own.
 *   - Energy capture is assumed proportional to uptake, so U is read as energy throughput
 *     in arbitrary units.
 *
 * Integrator: classical fourth-order Runge–Kutta with a fixed step. DEFAULT_DT = 0.02 model
 * time units keeps the error over 10 time units below 10⁻⁶ (tested).
 */

/** Stocks of the three boxes, each a dimensionless fraction of the total nutrient stock. */
export interface CyclingState {
  /** free nutrients, dimensionless (≥ 0) */
  N: number;
  /** living biomass, dimensionless (≥ 0) */
  B: number;
  /** detritus (dead organic matter), dimensionless (≥ 0) */
  D: number;
}

/** Rate constants, each per unit model time (illustrative; SI units do not apply). */
export interface CyclingParams {
  /** uptake rate constant u, per unit stock per unit model time (≥ 0) */
  u: number;
  /** mortality rate m, per unit model time (≥ 0) */
  m: number;
  /** decomposition rate d, per unit model time (≥ 0) */
  d: number;
}

/** Default rate constants (illustrative, per unit model time), as in CLAUDE.md and the mock-up. */
export const DEFAULT_PARAMS: Readonly<CyclingParams> = Object.freeze({ u: 3, m: 0.3, d: 0.3 });

/** Default starting stocks (illustrative, dimensionless fractions summing to 1). */
export const DEFAULT_STATE: Readonly<CyclingState> = Object.freeze({ N: 0.6, B: 0.2, D: 0.2 });

/** Illustrative slider range for the decomposition rate d, per unit model time. */
export const D_RANGE = { min: 0, max: 1 } as const;

/** Recommended RK4 time step, model time units. */
export const DEFAULT_DT = 0.02;

/** Source keys (into src/data/sources.json). */
export const SOURCES = {
  cyclingTheorem: ["morowitz1968", "morowitz1974"],
  review: "nielsen2020",
} as const;

function checkParams({ u, m, d }: CyclingParams): void {
  for (const [name, v] of [
    ["u", u],
    ["m", m],
    ["d", d],
  ] as const) {
    if (!Number.isFinite(v) || v < 0) {
      throw new RangeError(`rate ${name} must be a finite number ≥ 0, got ${v}`);
    }
  }
}

function checkState({ N, B, D }: CyclingState): void {
  for (const [name, v] of [
    ["N", N],
    ["B", B],
    ["D", D],
  ] as const) {
    if (!Number.isFinite(v) || v < 0) {
      throw new RangeError(`stock ${name} must be a finite number ≥ 0, got ${v}`);
    }
  }
}

function checkDt(dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError(`time step dt must be a finite number > 0, got ${dt}`);
  }
}

/** Total nutrient stock N + B + D, dimensionless. */
export function total(s: CyclingState): number {
  return s.N + s.B + s.D;
}

/** Uptake flux U = u N B, the energy throughput (arbitrary units per unit model time). */
export function throughput(s: CyclingState, p: CyclingParams): number {
  checkState(s);
  checkParams(p);
  return p.u * s.N * s.B;
}

function rates(N: number, B: number, D: number, { u, m, d }: CyclingParams): CyclingState {
  const U = u * N * B;
  const mort = m * B;
  const dec = d * D;
  return { N: dec - U, B: U - mort, D: mort - dec };
}

/** Time derivatives (dN/dt, dB/dt, dD/dt), per unit model time. They sum to zero. */
export function derivatives(s: CyclingState, p: CyclingParams): CyclingState {
  checkState(s);
  checkParams(p);
  return rates(s.N, s.B, s.D, p);
}

function rk4(s: CyclingState, p: CyclingParams, dt: number): CyclingState {
  const h = dt / 2;
  const k1 = rates(s.N, s.B, s.D, p);
  const k2 = rates(s.N + h * k1.N, s.B + h * k1.B, s.D + h * k1.D, p);
  const k3 = rates(s.N + h * k2.N, s.B + h * k2.B, s.D + h * k2.D, p);
  const k4 = rates(s.N + dt * k3.N, s.B + dt * k3.B, s.D + dt * k3.D, p);
  const w = dt / 6;
  return {
    N: s.N + w * (k1.N + 2 * k2.N + 2 * k3.N + k4.N),
    B: s.B + w * (k1.B + 2 * k2.B + 2 * k3.B + k4.B),
    D: s.D + w * (k1.D + 2 * k2.D + 2 * k3.D + k4.D),
  };
}

/** One RK4 step of length dt (model time units). Returns a new state. */
export function step(s: CyclingState, p: CyclingParams, dt: number): CyclingState {
  checkState(s);
  checkParams(p);
  checkDt(dt);
  return rk4(s, p, dt);
}

/**
 * Integrate for `steps` RK4 steps of length dt. Returns the start and then every
 * `every`-th state (so steps / every + 1 states when `every` divides `steps`).
 */
export function simulate(
  s: CyclingState,
  p: CyclingParams,
  dt: number,
  steps: number,
  every = 1,
): CyclingState[] {
  checkState(s);
  checkParams(p);
  checkDt(dt);
  if (!Number.isInteger(steps) || steps < 0) {
    throw new RangeError(`steps must be an integer ≥ 0, got ${steps}`);
  }
  if (!Number.isInteger(every) || every < 1) {
    throw new RangeError(`every must be an integer ≥ 1, got ${every}`);
  }
  const out: CyclingState[] = [{ N: s.N, B: s.B, D: s.D }];
  let x = s;
  for (let i = 1; i <= steps; i++) {
    x = rk4(x, p, dt);
    if (i % every === 0) out.push(x);
  }
  return out;
}

/**
 * Residual nutrients N∞ when d = 0, from the final-size relation
 * N∞ − k ln N∞ = N₀ + B₀ − k ln N₀ with k = m/u, solved by bisection in ln N.
 */
function residualNutrients(N0: number, B0: number, k: number): number {
  const C = N0 + B0 - k * Math.log(N0);
  const g = (y: number) => Math.exp(y) - k * y - C;
  // g is decreasing for N < k; g(ln min(N0, k)) ≤ −B0 < 0 and g(y) > 0 for y < −C/k.
  let hi = Math.log(Math.min(N0, k));
  let lo = Math.min(hi, -C / k) - 1;
  for (let i = 0; i < 200 && hi - lo > 1e-15; i++) {
    const mid = (lo + hi) / 2;
    if (g(mid) > 0) lo = mid;
    else hi = mid;
  }
  return Math.exp((lo + hi) / 2);
}

/**
 * The long-time state reached from `from` (default DEFAULT_STATE), analytically.
 * Its total equals the total of `from`. See the module header for the cases:
 * coexistence when d > 0 and uT > m; nutrients only when biomass cannot persist;
 * detritus plus a residual of nutrients when d = 0.
 *
 * @throws RangeError if u ≤ 0 or m ≤ 0 (the steady state then needs separate cases that
 *   the view never uses), or on any invalid rate or stock.
 */
export function steadyState(p: CyclingParams, from: CyclingState = DEFAULT_STATE): CyclingState {
  checkParams(p);
  checkState(from);
  const { u, m, d } = p;
  if (u <= 0 || m <= 0) {
    throw new RangeError(`steadyState needs u > 0 and m > 0, got u = ${u}, m = ${m}`);
  }
  const T = total(from);
  const k = m / u;

  if (from.B === 0) {
    // No biomass, so no uptake ever: only decomposition acts.
    return d > 0 ? { N: T, B: 0, D: 0 } : { N: from.N, B: 0, D: from.D };
  }
  if (d === 0) {
    if (from.N === 0) return { N: 0, B: 0, D: T };
    const N = residualNutrients(from.N, from.B, k);
    return { N, B: 0, D: T - N };
  }
  if (T <= k) return { N: T, B: 0, D: 0 };
  const free = T - k;
  return { N: k, B: (free * d) / (m + d), D: (free * m) / (m + d) };
}
