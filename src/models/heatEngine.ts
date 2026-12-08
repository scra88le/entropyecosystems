/**
 * Ch 6 · Link 7: working at the limit. A two-box heat engine at maximum power.
 *
 * A heat flux J flows from a hot box (temperature T_h) to a cold box (temperature T_c)
 * through an ideal (Carnot) engine. The boxes are not held at fixed temperatures: the
 * flux that drives the engine also depletes the temperature difference that makes work
 * possible. Following Kleidon (2023, kleidon2023, §2.4, eqs 6–9; Carnot limit eq. 4), the
 * temperature difference falls linearly with the flux, so power, the product of a rising
 * flux and a falling efficiency, peaks at an intermediate flux: the maximum-power limit.
 *
 * Equations (SI units)
 *   Flux as a share of the input       x   = J / R                         [1]
 *   Temperature difference remaining   ΔT  = ΔT_max (1 − x)                [K]
 *   Hot-box temperature                T_h = T_c + ΔT                      [K]
 *   Carnot efficiency                  η   = ΔT / T_h = 1 − T_c / T_h      [1]
 *   Power                              P   = J η                           [W m⁻²]
 *   Entropy production                 σ   = J (1/T_c − 1/T_h) = P / T_c   [W m⁻² K⁻¹]
 *
 * The work is dissipated back into heat at the cold side (as in Kleidon 2023, Appendix A,
 * which shows that this keeps the eq. 4 limit), so the whole flux J leaves through the cold
 * box. The total entropy production is then J (1/T_c − 1/T_h), which equals P / T_c exactly:
 * here σ and P peak at the same flux. (σ is computed as J ΔT / (T_c T_h), the same quantity
 * without the cancellation of 1/T_c − 1/T_h when ΔT is small.)
 *
 * Maximum power (closed form, used to check the numerical search)
 *   dP/dJ = η − x ΔT_max T_c / T_h² = 0  ⇒  T_h* = √(T_c (T_c + ΔT_max)),  x* = T_h* / (T_c + T_h*).
 *   With the defaults x* ≈ 0.526 (J* ≈ 126 W m⁻²) and η* = 1 − √(T_c / T_h,max) ≈ 10.0%, about
 *   half the largest Carnot efficiency ΔT_max / (T_c + ΔT_max) ≈ 19.0%. The expression for η*
 *   has the same form as the Curzon–Ahlborn efficiency (Curzon & Ahlborn 1975, curzon1975),
 *   but their engine is a different model (fixed reservoirs, losses in finite-rate heat
 *   transfer); it is given for context only.
 *
 * State: none. Every output is a closed-form function of J and the parameters.
 *
 * Parameters
 *   R        input flux (≈ absorbed sunlight, global mean), 240 W m⁻²
 *            sourced: stephens2015, prsa2016 (S (1 − α)/4 ≈ 238 W m⁻², rounded to 240)
 *   T_c      cold temperature (planetary emission temperature), 255 K
 *            sourced: stephens2015, codata2018 (from J and the Stefan–Boltzmann constant)
 *   ΔT_max   temperature difference with no flux, 60 K            illustrative
 *   J        heat flux, slider over [0, R] W m⁻², default 0.2 R = 48 W m⁻²   illustrative
 *
 * Invariants (tested in heatEngine.test.ts)
 *   - P(0) = P(R) = 0; one interior maximum.
 *   - 0 ≤ η ≤ ΔT_max / (T_c + ΔT_max).
 *   - σ ≥ 0 for every J in [0, R]; σ = P / T_c.
 *
 * Simplifications
 *   - Two well-mixed boxes; the depletion of ΔT is linear in J (Kleidon's linear
 *     approximation), not derived from a radiative or dynamical model.
 *   - The engine itself is reversible: all irreversibility is in the heat flux and in the
 *     dissipation of the work at the cold side.
 *   - Global-mean, steady-state values; no seasons, no spatial structure.
 */

/** Parameters of the two-box engine. */
export interface HeatEngineParams {
  /** input flux R (≈ absorbed sunlight), W m⁻² (> 0) */
  R: number;
  /** cold temperature T_c (emission temperature), K (> 0) */
  Tc: number;
  /** temperature difference with no heat flux, ΔT_max, K (> 0) */
  deltaTMax: number;
}

/** The engine's state at one heat flux. */
export interface EngineState {
  /** heat flux J, W m⁻² */
  J: number;
  /** flux as a share of R, x = J / R, dimensionless */
  x: number;
  /** temperature difference remaining ΔT, K */
  deltaT: number;
  /** hot-box temperature T_h, K */
  Th: number;
  /** Carnot efficiency η = ΔT / T_h, dimensionless */
  eta: number;
  /** power P = J η, W m⁻² */
  power: number;
  /** total entropy production σ = J (1/T_c − 1/T_h) = P / T_c, W m⁻² K⁻¹ */
  entropyProduction: number;
}

/**
 * Defaults: R = 240 W m⁻² (sourced: stephens2015, prsa2016), T_c = 255 K (sourced:
 * stephens2015, codata2018), ΔT_max = 60 K (illustrative).
 */
export const DEFAULT_PARAMS: Readonly<HeatEngineParams> = Object.freeze({
  R: 240,
  Tc: 255,
  deltaTMax: 60,
});

/** Default heat flux, W m⁻² (illustrative: 0.2 R). */
export const DEFAULT_FLUX = 0.2 * DEFAULT_PARAMS.R;

/** Source keys (into src/data/sources.json). */
export const SOURCES = {
  maxPower: "kleidon2023",
  carnot: "kleidon2023",
  absorbed: ["stephens2015", "prsa2016"],
  emission: ["stephens2015", "codata2018"],
  /** Context only: a different engine model, with losses in finite-rate heat transfer. */
  curzonAhlborn: "curzon1975",
} as const;

function checkParams({ R, Tc, deltaTMax }: HeatEngineParams): void {
  for (const [name, v, unit] of [
    ["R", R, "W m⁻²"],
    ["Tc", Tc, "K"],
    ["deltaTMax", deltaTMax, "K"],
  ] as const) {
    if (!Number.isFinite(v) || v <= 0) {
      throw new RangeError(`${name} must be a finite number > 0 ${unit}, got ${v}`);
    }
  }
}

function checkFlux(J: number, R: number): void {
  if (!Number.isFinite(J) || J < 0 || J > R) {
    throw new RangeError(`heat flux J must be in [0, R] = [0, ${R}] W m⁻², got ${J}`);
  }
}

/** Slider range for the heat flux, W m⁻²: [0, R]. */
export function fluxRange(params: HeatEngineParams = DEFAULT_PARAMS): { min: number; max: number } {
  checkParams(params);
  return { min: 0, max: params.R };
}

/** Largest Carnot efficiency, reached as J → 0: ΔT_max / (T_c + ΔT_max), dimensionless. */
export function carnotMax(params: HeatEngineParams = DEFAULT_PARAMS): number {
  checkParams(params);
  return params.deltaTMax / (params.Tc + params.deltaTMax);
}

function evaluate(J: number, { R, Tc, deltaTMax }: HeatEngineParams): EngineState {
  const x = J / R;
  const deltaT = deltaTMax * (1 - x);
  const Th = Tc + deltaT;
  const eta = deltaT / Th;
  const power = J * eta;
  const entropyProduction = (J * deltaT) / (Tc * Th);
  return { J, x, deltaT, Th, eta, power, entropyProduction };
}

/**
 * The engine at heat flux J (W m⁻²).
 * @throws RangeError if J is outside [0, R] or a parameter is not finite and positive.
 */
export function engine(J: number, params: HeatEngineParams = DEFAULT_PARAMS): EngineState {
  checkParams(params);
  checkFlux(J, params.R);
  return evaluate(J, params);
}

/** Analytic dP/dJ = η − x ΔT_max T_c / T_h², dimensionless (W m⁻² per W m⁻²). */
export function powerDerivative(J: number, params: HeatEngineParams = DEFAULT_PARAMS): number {
  checkParams(params);
  checkFlux(J, params.R);
  const { x, eta, Th } = evaluate(J, params);
  return eta - (x * params.deltaTMax * params.Tc) / (Th * Th);
}

/** Closed-form flux at maximum power, W m⁻²: J* = R T_h* / (T_c + T_h*), T_h* = √(T_c (T_c + ΔT_max)). */
export function analyticOptimum(params: HeatEngineParams = DEFAULT_PARAMS): number {
  checkParams(params);
  const { R, Tc, deltaTMax } = params;
  const Th = Math.sqrt(Tc * (Tc + deltaTMax));
  return (R * Th) / (Tc + Th);
}

/** Golden-section search for the maximum of f on [a, b] (f unimodal there). */
function goldenMax(f: (J: number) => number, a: number, b: number): number {
  const g = (Math.sqrt(5) - 1) / 2;
  const tol = 1e-12 * (b - a);
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  let fc = f(c);
  let fd = f(d);
  while (b - a > tol) {
    if (fc > fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - g * (b - a);
      fc = f(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + g * (b - a);
      fd = f(d);
    }
  }
  return (a + b) / 2;
}

/**
 * The engine at maximum power, found by golden-section search over J in [0, R] (checked
 * against analyticOptimum in the tests).
 */
export function maxPower(params: HeatEngineParams = DEFAULT_PARAMS): EngineState {
  checkParams(params);
  const J = goldenMax((j) => evaluate(j, params).power, 0, params.R);
  return evaluate(J, params);
}

/**
 * The engine at maximum entropy production, by the same search on σ. Because σ = P / T_c
 * here, this is the same flux as maximum power (in this model only).
 */
export function maxEntropyProduction(params: HeatEngineParams = DEFAULT_PARAMS): EngineState {
  checkParams(params);
  const J = goldenMax((j) => evaluate(j, params).entropyProduction, 0, params.R);
  return evaluate(J, params);
}
