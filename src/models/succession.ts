/**
 * Ch 7 · Link 7: succession and climate. Illustrative recovery of a forest after clearing.
 *
 * Four curves against the years since clearing, t ∈ [0, 400] yr. Each is a closed-form
 * function of t; there is no state and no integration.
 *
 * Equations (t in years; every output is dimensionless except the cooling, in kelvin)
 *   Exergy captured, share of its plateau     C(t)  = 1 − exp(−t / τ_c)
 *   Logistic build-up of stored exergy        L(t)  = 1 / (1 + exp(−(t − t_s) / w_s))
 *   Exergy stored, share of a mature forest's S(t)  = (L(t) − L(0)) / (L(400) − L(0))
 *   Share of incoming radiation to ET         ET(t) = ET₀ + (ET_max − ET₀)(1 − exp(−t / τ_e))
 *   Surface cooling relative to bare ground   ΔT(t) = ΔT_max (ET(t) − ET₀) / (ET_max − ET₀)
 *                                                   = ΔT_max (1 − exp(−t / τ_e))        [K]
 *
 * S is rescaled so that S(0) = 0 and S(400 yr) = 1 exactly: "mature" here means the forest
 * at the end of the plotted range. ET is not rescaled: it approaches ET_max only as t → ∞,
 * and at 400 yr is ET_max − (ET_max − ET₀) exp(−400/τ_e), about 1.1 × 10⁻⁶ below it, which
 * no readout can show. Leaving it unscaled keeps ET_max a true asymptote, as the source
 * value (a mature forest's share) suggests, and keeps the cooling formula exact.
 *
 * Parameters
 *   τ_c      time constant of exergy capture, 15 yr                       illustrative
 *   t_s      midpoint of the build-up of stored exergy, 90 yr             illustrative
 *   w_s      width of that build-up, 25 yr                                illustrative
 *   ET_max   share of incoming radiation to evapotranspiration in a mature forest, 0.70
 *            sourced: nielsen2020 §7.6.1 (mature Amazon rainforest, about 70%)
 *   ET₀      share on bare ground, 0.02                                   illustrative
 *            (the same source gives about 2% for the Sahara; used as a reference point,
 *            exported as SAHARA_ET, not as a measurement of a cleared plot)
 *   τ_e      time constant of the recovery of ET, 30 yr                   illustrative
 *   ΔT_max   cooling of a mature forest relative to bare ground, 25 K
 *            from nielsen2020 §7.6.1: mature surfaces "up to 25 °C" cooler than their
 *            surroundings. Taking that upper figure as the mature value, relative to bare
 *            ground, is this model's assumption (a temperature difference, so 25 K)
 *
 * The SHAPES of all four curves are illustrative. They are chosen to match the pattern in
 * Nielsen et al. (2020) §7.7 and Fig. 20: during succession the exergy an ecosystem captures
 * rises quickly and levels off while it is still young, whereas the exergy it stores (biomass
 * and structure) keeps rising long after. They are not fitted to data; MODIS land-surface
 * temperature and evapotranspiration will replace them in a later phase. Kleidon (2023)
 * (kleidon2023) is the source for vegetation's effect on the surface energy balance in the
 * chapter text.
 *
 * Units: time is in years rather than seconds because the curves are illustrative shapes on a
 * succession timescale, not rates used in any flux calculation.
 *
 * Invariants (tested in succession.test.ts)
 *   - C(0) = S(0) = 0, ET(0) = ET₀, ΔT(0) = 0; S(400) = 1.
 *   - C, S, ET and ΔT rise monotonically; 0 ≤ C, S ≤ 1; ET₀ ≤ ET ≤ ET_max; 0 ≤ ΔT ≤ ΔT_max.
 *   - With the defaults, C reaches 90% (at 34.5 yr) before S reaches 50% (91.3 yr), and
 *     well before S reaches 90% (145.7 yr).
 */

/** Parameters of the illustrative recovery curves. */
export interface SuccessionParams {
  /** time constant of exergy capture τ_c, yr (> 0) */
  tauC: number;
  /** midpoint of the logistic build-up of stored exergy t_s, yr (finite) */
  tMid: number;
  /** width of the logistic build-up of stored exergy w_s, yr (> 0) */
  width: number;
  /** share of incoming radiation to evapotranspiration in a mature forest, ET_max, dimensionless (ET₀ < ET_max ≤ 1) */
  etMax: number;
  /** share of incoming radiation to evapotranspiration on bare ground, ET₀, dimensionless (0 ≤ ET₀ < ET_max) */
  et0: number;
  /** time constant of the recovery of evapotranspiration τ_e, yr (> 0) */
  tauE: number;
  /** surface cooling of a mature forest relative to bare ground, ΔT_max, K (> 0) */
  coolingMax: number;
}

/** The recovering forest at one time since clearing. */
export interface SuccessionState {
  /** years since clearing t, yr */
  t: number;
  /** exergy captured, share of its plateau C, dimensionless in [0, 1] */
  captured: number;
  /** exergy stored, share of a mature (400-yr) forest's S, dimensionless in [0, 1] */
  stored: number;
  /** share of incoming radiation to evapotranspiration ET, dimensionless in [ET₀, ET_max] */
  et: number;
  /** surface cooling relative to bare ground ΔT, K, in [0, ΔT_max] */
  cooling: number;
}

/**
 * Defaults: τ_c = 15 yr, t_s = 90 yr, w_s = 25 yr, ET₀ = 0.02, τ_e = 30 yr (illustrative);
 * ET_max = 0.70 and ΔT_max = 25 K (sourced: nielsen2020 §7.6.1).
 */
export const DEFAULTS: Readonly<SuccessionParams> = Object.freeze({
  tauC: 15,
  tMid: 90,
  width: 25,
  etMax: 0.7,
  et0: 0.02,
  tauE: 30,
  coolingMax: 25,
});

/** Years since clearing covered by the model, yr. */
export const T_RANGE = Object.freeze({ min: 0, max: 400 });

/** Default years since clearing shown on load, yr (illustrative). */
export const DEFAULT_T = 40;

/**
 * Share of incoming radiation to evapotranspiration over the Sahara, about 2%,
 * dimensionless (sourced: nielsen2020 §7.6.1). A reference point on the ET scale.
 */
export const SAHARA_ET = 0.02;

/** Source keys (into src/data/sources.json). */
export const SOURCES = Object.freeze({
  /** ET_max, ΔT_max, the Sahara's 2% (§7.6.1) and the curve shapes (§7.7, Fig. 20). */
  review: "nielsen2020",
  /** Vegetation and the surface energy balance. */
  vegetation: "kleidon2023",
} as const);

/** Which of the two exergy curves timeToShare inverts. */
export type ShareKey = "captured" | "stored";

function checkParams(p: SuccessionParams): void {
  for (const [name, v, unit] of [
    ["tauC", p.tauC, "yr"],
    ["width", p.width, "yr"],
    ["tauE", p.tauE, "yr"],
    ["coolingMax", p.coolingMax, "K"],
  ] as const) {
    if (!Number.isFinite(v) || v <= 0) {
      throw new RangeError(`${name} must be a finite number > 0 ${unit}, got ${v}`);
    }
  }
  if (!Number.isFinite(p.tMid)) {
    throw new RangeError(`tMid must be a finite number of years, got ${p.tMid}`);
  }
  if (!Number.isFinite(p.et0) || !Number.isFinite(p.etMax)) {
    throw new RangeError(`et0 and etMax must be finite, got ${p.et0} and ${p.etMax}`);
  }
  if (!(p.et0 >= 0 && p.et0 < p.etMax && p.etMax <= 1)) {
    throw new RangeError(
      `need 0 ≤ et0 < etMax ≤ 1 (shares of incoming radiation), got et0 = ${p.et0}, etMax = ${p.etMax}`,
    );
  }
}

function checkT(t: number): void {
  if (!Number.isFinite(t) || t < T_RANGE.min || t > T_RANGE.max) {
    throw new RangeError(
      `years since clearing must be in [${T_RANGE.min}, ${T_RANGE.max}] yr, got ${t}`,
    );
  }
}

function logistic(t: number, p: SuccessionParams): number {
  return 1 / (1 + Math.exp(-(t - p.tMid) / p.width));
}

function evaluate(t: number, p: SuccessionParams): SuccessionState {
  const captured = 1 - Math.exp(-t / p.tauC);
  const L0 = logistic(T_RANGE.min, p);
  const stored = (logistic(t, p) - L0) / (logistic(T_RANGE.max, p) - L0);
  const etGain = 1 - Math.exp(-t / p.tauE);
  const et = Math.min(p.etMax, p.et0 + (p.etMax - p.et0) * etGain);
  const cooling = p.coolingMax * etGain;
  return { t, captured, stored, et, cooling };
}

/**
 * The recovering forest t years after clearing.
 * @param t years since clearing, yr, in [0, 400]
 * @throws RangeError if t is outside [0, 400] yr or a parameter is invalid.
 */
export function state(t: number, params: SuccessionParams = DEFAULTS): SuccessionState {
  checkParams(params);
  checkT(t);
  return evaluate(t, params);
}

/**
 * n states evenly spaced over [0, 400] yr, endpoints included.
 * @throws RangeError if n is not an integer ≥ 2 or a parameter is invalid.
 */
export function curve(params: SuccessionParams = DEFAULTS, n = 201): SuccessionState[] {
  checkParams(params);
  if (!Number.isInteger(n) || n < 2) {
    throw new RangeError(`curve needs an integer number of points ≥ 2, got ${n}`);
  }
  const { min, max } = T_RANGE;
  return Array.from({ length: n }, (_, i) =>
    evaluate(i === n - 1 ? max : min + ((max - min) * i) / (n - 1), params),
  );
}

/**
 * The first time since clearing, yr, at which exergy captured or exergy stored reaches the
 * given share (closed form). Returns Infinity if the share is not reached by 400 yr.
 * @param share target share, dimensionless, in [0, 1]
 * @throws RangeError for an unknown key, a share outside [0, 1] or an invalid parameter.
 */
export function timeToShare(
  key: ShareKey,
  share: number,
  params: SuccessionParams = DEFAULTS,
): number {
  checkParams(params);
  if (!Number.isFinite(share) || share < 0 || share > 1) {
    throw new RangeError(`share must be in [0, 1], got ${share}`);
  }
  if (share === 0) return T_RANGE.min;
  let t: number;
  if (key === "captured") {
    t = -params.tauC * Math.log1p(-share);
  } else if (key === "stored") {
    if (share === 1) return T_RANGE.max;
    const L0 = logistic(T_RANGE.min, params);
    const L = L0 + share * (logistic(T_RANGE.max, params) - L0);
    t = params.tMid + params.width * Math.log(L / (1 - L));
  } else {
    throw new RangeError(`key must be "captured" or "stored", got ${String(key)}`);
  }
  return t > T_RANGE.max ? Infinity : Math.max(T_RANGE.min, t);
}
