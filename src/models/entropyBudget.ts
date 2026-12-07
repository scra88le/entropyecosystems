/**
 * Ch 1 · Link 1: Earth's radiative entropy budget.
 *
 * A steady-state, global-mean, zero-dimensional model of the entropy carried by the
 * radiation Earth absorbs and emits. There is no time step: every output is a closed-form
 * function of the inputs.
 *
 * Equations (SI units)
 *   Absorbed flux (global mean)     J  = S (1 − α) / 4                     [W m⁻²]
 *   Emission temperature            Tₑ = (J / σ_SB)^(1/4)                  [K]
 *   Entropy flux in (sunlight)      Ṡ_in  = (4/3) J / T☉                   [W m⁻² K⁻¹]
 *   Entropy flux out (thermal IR)   Ṡ_out = (4/3) J / Tₑ                   [W m⁻² K⁻¹]
 *   Net entropy export              σ  = Ṡ_out − Ṡ_in = (4/3)(J/Tₑ − J/T☉) [W m⁻² K⁻¹]
 *   Ratio out/in                    Ṡ_out / Ṡ_in = T☉ / Tₑ                 [1]
 *   Exergy share of sunlight        ψ  = 1 − (4/3)(T₀/T☉) + (1/3)(T₀/T☉)⁴,
 *                                   with T₀ = Tₑ (Petela 1964, petela1964) [1]
 *
 * The factor 4/3 is the entropy-to-energy ratio of blackbody radiation (s = (4/3) u / T).
 * In steady state the Earth system's entropy does not change (dS = 0), so by Prigogine's
 * balance dS = dᵢS + dₑS the net export σ = −dₑS equals the entropy produced inside the
 * Earth system, dᵢS ≥ 0 (Nielsen et al. 2020, nielsen2020).
 *
 * State: none. Inputs are S, α and T☉; every output follows from them.
 *
 * Parameters
 *   S     solar constant, 1361 W m⁻²             sourced: prsa2016 (IAU 2015 nominal
 *                                                 total solar irradiance)
 *   α     planetary albedo, default 0.3 [1]      sourced: stephens2015
 *   T☉    solar radiation temperature,
 *         default 5772 K                         sourced: prsa2016 (nominal T_eff)
 *   σ_SB  Stefan–Boltzmann constant,
 *         5.670374419e-8 W m⁻² K⁻⁴               sourced: codata2018
 *   Slider ranges: α ∈ [0, 0.7], T☉ ∈ [3000, 9000] K   illustrative
 *
 * Invariants (tested in entropyBudget.test.ts)
 *   - Energy balance: σ_SB Tₑ⁴ = J.
 *   - σ ≥ 0 whenever T☉ ≥ Tₑ; σ = 0 and ψ = 0 when T☉ = Tₑ (no gradient).
 *   - σ falls strictly as α rises (for T☉ > (4/3) Tₑ, which holds over the slider ranges).
 *   - ψ ≥ 0 always; ψ ≤ 1 whenever T☉ ≥ Tₑ (over the slider ranges ψ runs from about 0.88 to 0.97).
 *     Petela's formula exceeds 1 only when Tₑ/T☉ > 4^(1/3) ≈ 1.59, a regime the model
 *     does not claim to describe (σ is negative there too).
 *   - J = 0 (α = 1 or S = 0): Tₑ = 0, all fluxes 0, σ = 0, ψ = 0, ratio = null.
 *
 * Simplifications
 *   - Sunlight is counted as a direct blackbody beam from a surface at T☉. Radiance is
 *     conserved along a ray, so the beam itself carries (4/3)J/T☉. Counting sunlight instead
 *     as dilute, isotropic radiation (as it becomes once scattered) gives a larger Ṡ_in and
 *     a smaller σ; the result depends on how radiation entropy is counted (Wu & Liu 2010,
 *     wuliu2010).
 *   - Reflected sunlight, and the entropy it carries, is left out: only the absorbed flux J
 *     enters the budget.
 *   - Earth emits as a single blackbody at one planetary emission temperature Tₑ; no
 *     atmosphere, spectral structure or spatial variation.
 *   - The solar-temperature input changes only the radiation temperature of sunlight, not
 *     the flux S: J and Tₑ do not depend on T☉.
 */

/** Solar constant (IAU 2015 nominal total solar irradiance), W m⁻². Source: prsa2016. */
export const SOLAR_CONSTANT = 1361;

/** Default planetary (Bond) albedo, dimensionless. Source: stephens2015. */
export const DEFAULT_ALBEDO = 0.3;

/** Default solar radiation temperature (IAU 2015 nominal T_eff), K. Source: prsa2016. */
export const DEFAULT_SOLAR_TEMPERATURE = 5772;

/** Stefan–Boltzmann constant, W m⁻² K⁻⁴. Source: codata2018. */
export const STEFAN_BOLTZMANN = 5.670374419e-8;

/** Illustrative slider range for the albedo, dimensionless. */
export const ALBEDO_RANGE = { min: 0, max: 0.7 } as const;

/** Illustrative slider range for the solar radiation temperature, K. */
export const SOLAR_TEMPERATURE_RANGE = { min: 3000, max: 9000 } as const;

/** Source keys (into src/data/sources.json) for the sourced parameters. */
export const SOURCES = {
  solarConstant: "prsa2016",
  albedo: "stephens2015",
  solarTemperature: "prsa2016",
  stefanBoltzmann: "codata2018",
  entropyBalance: "nielsen2020",
  exergyShare: "petela1964",
} as const;

export interface EntropyBudgetInput {
  /** solar constant, W m⁻² (≥ 0; default 1361) */
  solarConstant?: number;
  /** planetary albedo, dimensionless, in [0, 1] (default 0.3) */
  albedo?: number;
  /** radiation temperature of sunlight, K (> 0; default 5772) */
  solarTemperature?: number;
}

export interface EntropyBudget {
  /** absorbed solar flux J, global mean, W m⁻² */
  absorbedFlux: number;
  /** planetary emission temperature Tₑ, K (0 when J = 0) */
  emissionTemperature: number;
  /** entropy flux arriving with sunlight, (4/3) J / T☉, W m⁻² K⁻¹ */
  entropyIn: number;
  /** entropy flux leaving as thermal radiation, (4/3) J / Tₑ, W m⁻² K⁻¹ */
  entropyOut: number;
  /** net entropy export σ = out − in, W m⁻² K⁻¹; equals internal entropy production in steady state */
  netExport: number;
  /** ratio out/in = T☉ / Tₑ, dimensionless; null when J = 0 (no flux, so no ratio) */
  ratio: number | null;
  /** exergy share of sunlight ψ (Petela, T₀ = Tₑ), dimensionless; in [0, 1] when T☉ ≥ Tₑ; 0 when J = 0 */
  exergyShare: number;
}

/**
 * Earth's radiative entropy budget in steady state.
 *
 * @throws RangeError if albedo is outside [0, 1], solarTemperature is not a finite
 *   positive number, or solarConstant is not a finite non-negative number.
 */
export function entropyBudget({
  solarConstant = SOLAR_CONSTANT,
  albedo = DEFAULT_ALBEDO,
  solarTemperature = DEFAULT_SOLAR_TEMPERATURE,
}: EntropyBudgetInput = {}): EntropyBudget {
  if (!Number.isFinite(solarConstant) || solarConstant < 0) {
    throw new RangeError(`solarConstant must be a finite number ≥ 0 W m⁻², got ${solarConstant}`);
  }
  if (!Number.isFinite(albedo) || albedo < 0 || albedo > 1) {
    throw new RangeError(`albedo must be in [0, 1], got ${albedo}`);
  }
  if (!Number.isFinite(solarTemperature) || solarTemperature <= 0) {
    throw new RangeError(`solarTemperature must be a finite number > 0 K, got ${solarTemperature}`);
  }

  const absorbedFlux = (solarConstant * (1 - albedo)) / 4;

  // No absorbed flux: nothing to emit, no entropy carried either way, no exergy to share.
  if (absorbedFlux === 0) {
    return {
      absorbedFlux: 0,
      emissionTemperature: 0,
      entropyIn: 0,
      entropyOut: 0,
      netExport: 0,
      ratio: null,
      exergyShare: 0,
    };
  }

  const emissionTemperature = (absorbedFlux / STEFAN_BOLTZMANN) ** 0.25;
  const entropyIn = ((4 / 3) * absorbedFlux) / solarTemperature;
  const entropyOut = ((4 / 3) * absorbedFlux) / emissionTemperature;
  const netExport =
    (4 / 3) * (absorbedFlux / emissionTemperature - absorbedFlux / solarTemperature);
  const ratio = solarTemperature / emissionTemperature;

  // ψ(x) ≥ 0 for all x ≥ 0 (minimum 0 at x = 1), so the floor only removes round-off.
  // No ceiling: ψ ≤ 1 holds for x ≤ 4^(1/3), which covers every T☉ ≥ Tₑ.
  const x = emissionTemperature / solarTemperature;
  const exergyShare = Math.max(0, 1 - (4 / 3) * x + (1 / 3) * x ** 4);

  return {
    absorbedFlux,
    emissionTemperature,
    entropyIn,
    entropyOut,
    netExport,
    ratio,
    exergyShare,
  };
}
