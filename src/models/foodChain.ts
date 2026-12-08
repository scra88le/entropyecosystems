/**
 * Ch 5 · Link 6: trophic layers. A linear food chain with a fixed transfer efficiency.
 *
 * Primary production F₀ enters at the producers. At each step up the chain only a fraction
 * ε (the trophic transfer efficiency) of the energy flowing into one level flows into the
 * next (Lindeman's trophic-dynamic picture, lindeman1942). "Roughly a tenth" is a common rule
 * of thumb (cushman2023 §4: about 90% lost per trophic level, less lost in aquatic webs).
 * The rest, F_n (1 − ε), is not passed on: part is respired as heat by the consumers, and the
 * rest leaves as dead matter (detritus, faeces, unconsumed biomass) to the decomposers, which
 * dissipate most of it as heat in turn. In a steady state all of the
 * energy is eventually degraded to heat, but the model does not track the detritus
 * pathway, so "not passed on" is not all heat at the step where it leaves the chain.
 *
 * Units: energy flows in arbitrary units of primary production (F₀ = 1000 units,
 * illustrative); multiply by any flux unit (e.g. W m⁻²) for a dimensional version. ε is
 * dimensionless.
 *
 * Equations
 *   Flow into level n           F_n = F₀ εⁿ,  n = 0 … L − 1
 *   Not passed on at step n     F_n − F_(n+1) = F_n (1 − ε),  n = 0 … L − 2
 *   Closure                     Σ_(n=0)^(L−2) (F_n − F_(n+1)) + F_(L−1) = F₀
 *
 * Parameters
 *   F₀   primary production, 1000 units               illustrative (mock-up), arbitrary units
 *   ε    transfer efficiency, default 0.10            "roughly a tenth": cushman2023 §4
 *        slider range 0.03–0.25                        illustrative
 *   L    number of levels, 4                           illustrative: producers, herbivores,
 *                                                      carnivores, top predators
 *
 * Invariants (tested in foodChain.test.ts)
 *   - Anchor (CLAUDE.md): F_n = F₀ εⁿ; the loss at each step is F_n − F_(n+1).
 *   - Energy closes: losses plus the flow into the top level equal F₀.
 *   - Flows fall monotonically for 0 < ε < 1; losses are ≥ 0.
 *   - ε < 1 strictly: a transfer with no loss would break the second law.
 *
 * Simplifications
 *   - A linear chain: no omnivory, no web structure, no detrital food chain feeding back.
 *   - One ε for every step (real efficiencies vary by level and ecosystem).
 *   - Steady state; flows, not stocks (biomass) are modelled.
 *   - The top level's own flow is consumed within it; nothing is passed on from it.
 */

/** Default primary production F₀, arbitrary energy units (illustrative). */
export const DEFAULT_F0 = 1000;

/** Default trophic transfer efficiency ε, dimensionless ("roughly a tenth"; see SOURCES). */
export const DEFAULT_EPS = 0.1;

/** Default number of trophic levels (illustrative). */
export const DEFAULT_LEVELS = 4;

/** Slider range for ε, dimensionless (illustrative). */
export const EPS_RANGE = { min: 0.03, max: 0.25 } as const;

/** Names of the default four levels, bottom to top. */
export const LEVEL_NAMES = ["Producers", "Herbivores", "Carnivores", "Top predators"] as const;

/**
 * Relative tolerance in levelsWithAtLeast: a flow counts as reaching the threshold if it is
 * at least threshold × (1 − THRESHOLD_TOLERANCE), so 1000 × 0.1³ (which rounds either side
 * of 1 depending on how it is computed) counts as 1 unit.
 */
export const THRESHOLD_TOLERANCE = 1e-9;

/** Source keys (into src/data/sources.json). */
export const SOURCES = { tenth: "cushman2023", trophicDynamics: "lindeman1942" } as const;

function checkFlows(F: readonly number[]): void {
  if (F.length < 1) throw new RangeError("flows must not be empty");
  for (let i = 0; i < F.length; i++) {
    if (!Number.isFinite(F[i]) || F[i] < 0) {
      throw new RangeError(`flow ${i} must be a finite number ≥ 0, got ${F[i]}`);
    }
  }
}

/**
 * Energy flow into each level, F_n = F₀ εⁿ for n = 0 … levels − 1 (units of F₀).
 * @param F0 primary production, arbitrary energy units (finite, ≥ 0)
 * @param eps transfer efficiency ε, dimensionless, 0 ≤ ε < 1
 * @param levels number of levels (integer ≥ 1)
 */
export function flows(F0: number, eps: number, levels: number): number[] {
  if (!Number.isFinite(F0) || F0 < 0) {
    throw new RangeError(`F0 must be a finite number ≥ 0, got ${F0}`);
  }
  if (!(eps >= 0 && eps < 1)) {
    throw new RangeError(`eps must be in [0, 1), got ${eps}`);
  }
  if (!Number.isInteger(levels) || levels < 1) {
    throw new RangeError(`levels must be an integer ≥ 1, got ${levels}`);
  }
  // Repeated multiplication: exact at the defaults (1000 → 100 → 10 → 1).
  const out = [F0];
  for (let n = 1; n < levels; n++) out.push(out[n - 1] * eps);
  return out;
}

/**
 * Energy not passed on at each transfer, F_n − F_(n+1), for n = 0 … length − 2 (units of F).
 * Respired as heat, or to detritus and the decomposers.
 */
export function notPassedOn(F: readonly number[]): number[] {
  checkFlows(F);
  const out: number[] = [];
  for (let n = 0; n + 1 < F.length; n++) {
    if (F[n + 1] > F[n]) {
      throw new RangeError(`flows must not rise up the chain (level ${n + 1} > level ${n})`);
    }
    out.push(F[n] - F[n + 1]);
  }
  return out;
}

/**
 * Number of levels whose flow is at least `threshold` (same units as F; default 1 unit),
 * with a relative tolerance of THRESHOLD_TOLERANCE.
 */
export function levelsWithAtLeast(F: readonly number[], threshold = 1): number {
  checkFlows(F);
  if (!Number.isFinite(threshold) || threshold < 0) {
    throw new RangeError(`threshold must be a finite number ≥ 0, got ${threshold}`);
  }
  const floor = threshold * (1 - THRESHOLD_TOLERANCE);
  let n = 0;
  for (const v of F) if (v >= floor) n++;
  return n;
}
