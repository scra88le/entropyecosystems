/**
 * Ch 2 · Link 2: Rayleigh–Bénard convection, a two-dimensional thermal lattice Boltzmann model.
 *
 * A layer of fluid between two rigid horizontal plates, the lower held hot and the upper
 * cold, with periodic side boundaries. Below the critical Rayleigh number the fluid stays at
 * rest and heat crosses by conduction alone; above it, convection rolls form and carry more.
 *
 * Equations (Oberbeck–Boussinesq, dimensional form)
 *   ∇·u = 0
 *   ∂u/∂t + (u·∇)u = −∇p/ρ₀ + ν∇²u + g α (T − T₀) ŷ
 *   ∂T/∂t + u·∇T  = κ∇²T
 *   Boundaries: u = 0 and T = T₀ + ΔT/2 on the lower plate (y = 0), u = 0 and
 *   T = T₀ − ΔT/2 on the upper plate (y = d); periodic in x with period L = 4d.
 *
 *   Rayleigh number   Ra = g α ΔT d³ / (ν κ)                   (rayleigh1916)       [1]
 *   Prandtl number    Pr = ν / κ                                                    [1]
 *   Nusselt number    Nu = 1 + ⟨u_y θ⟩ d / (κ ΔT)                                   [1]
 *     ⟨·⟩ is the average over the whole layer and θ = T − T₀. In a steady state the
 *     horizontally averaged vertical heat flux u_y θ − κ ∂θ/∂y is the same at every height,
 *     and the layer average of −κ ∂θ/∂y is exactly κ ΔT/d, so this volume-averaged form
 *     equals the wall-gradient Nusselt number. In a transient it is the layer-mean heat flux.
 *   Thermal dissipation (exact in a statistically steady state; ahlers2009 eq. 10)
 *     ε_θ = κ ⟨|∇θ|²⟩ = κ (ΔT/d)² Nu.
 *     For small ΔT/T₀ the entropy produced by heat conduction is k |∇T|²/T₀² per unit
 *     volume (k the thermal conductivity), so its layer mean divided by the value for pure
 *     conduction is Nu. thermalDissipationRatio() computes ⟨|∇θ|²⟩ d²/ΔT² directly from the
 *     field as a check (tested to match Nu within 3% in steady convection).
 *
 * Lattice Boltzmann scheme (shan1997: velocity and temperature on separate lattices)
 *   Flow:        D2Q9, BGK collision, relaxation time τ:  ν = c_s² (τ − ½), c_s² = 1/3.
 *   Temperature: D2Q5, BGK collision, relaxation time τ_T: κ = c_s² (τ_T − ½), c_s² = 1/3,
 *                equilibrium g_i^eq = w_i T (1 + 3 e_i·u), so T is a passive scalar
 *                advected by u.
 *   Buoyancy:    body force F = ρ₀ g α (T − T₀) ŷ, applied with the forcing scheme of
 *                guo2002 (velocity u = (Σ f_i e_i + F/2)/ρ and source term
 *                (1 − 1/2τ) w_i [3(e_i − u) + 9 (e_i·u) e_i]·F).
 *   Walls:       half-way bounce-back for the flow (no slip, wall half a node outside the
 *                first and last rows, so d = ny lattice spacings); anti-bounce-back for the
 *                temperature, g_ī = −g_i* + 2 w_i T_wall (Dirichlet, second order).
 *   One call to step(1) is one fused stream-and-collide update (pull scheme, two buffers).
 *
 * Lattice-unit mapping
 *   The model is dimensionless: lengths in lattice spacings δx = d/ny, times in steps δt,
 *   temperatures normalised so that the lower plate is 1 and the upper plate 0 (T₀ = ½,
 *   ΔT = 1). A physical layer of depth d [m] and diffusivity κ_phys [m² s⁻¹] maps to
 *   δx = d/ny and δt = κ_lattice δx² / κ_phys. Only Ra and Pr matter for the dynamics.
 *   Velocity scale: κ is held fixed (default 0.06 δx²/δt) and the slider changes the
 *   buoyancy g α ΔT = Ra ν κ / d³, which is what a temperature-difference control does.
 *   Then τ = 0.628 and τ_T = 0.68 at every slider position (stable BGK range), and the
 *   largest flow speed on the 128 × 32 grid at Ra = 5 Ra_c stays below 0.1 c_s
 *   (low Mach number, compressibility error O(Ma²); tested). The thermal diffusion time
 *   d²/κ is about 17,000 steps on the default grid.
 *
 * State: f (9 × nx × ny, flow populations), g (5 × nx × ny, temperature populations),
 *   double-buffered; macroscopic ρ, u, T at every node; the step count.
 *
 * Parameters
 *   Ra_c   critical Rayleigh number, rigid–rigid plates, 1707.762 [1]   sourced: shan1997
 *          (linear stability; critical wavenumber k_c = 3.117 d⁻¹, also shan1997)
 *   Ra/Ra_c  slider, default 0.6, range [0.2, 5] [1]                  illustrative
 *   Pr     Prandtl number, default 0.71 [1] (air-like; the onset does
 *          not depend on Pr)                                             illustrative
 *   nx × ny  grid, default 128 × 32 (aspect ratio 4: two roll pairs of
 *          wavenumber π d⁻¹, close to k_c)                               illustrative
 *   κ      thermal diffusivity in lattice units, default 0.06 δx²/δt    numerical choice
 *   amplitude  initial temperature perturbation, default 0.01 ΔT [1]    illustrative
 *
 * Invariants (tested in convection.test.ts)
 *   - Onset: kinetic energy decays below Ra_c and grows above it; the measured threshold is
 *     within ±5% of 1708.
 *   - Below onset the field relaxes to rest with the linear profile T = 1 − y/d and Nu = 1.
 *   - Mass Σ f is conserved to round-off (collision and bounce-back both conserve it).
 *   - Deterministic for a fixed seed; the field stays finite and T stays in [0, 1] (up to
 *     a small numerical overshoot) across the slider range, including abrupt changes.
 *   - In steady convection ⟨|∇θ|²⟩ d²/ΔT² = Nu (ahlers2009), to within discretisation error.
 *
 * Simplifications
 *   - Two-dimensional: straight rolls only, no three-dimensional instabilities.
 *   - Oberbeck–Boussinesq: density varies only in the buoyancy term; constant ν and κ;
 *     viscous heating neglected.
 *   - Coarse grid (32 nodes across the layer) and a weakly compressible, low-Mach scheme.
 *   - Periodic side boundaries instead of side walls; the box admits only wavelengths
 *     L/n = 4d/n, so the onset is measured for wavenumber π d⁻¹ (Ra_c(π) ≈ 1707.92,
 *     about 0.01% above Ra_c(k_c) = 1707.76).
 *
 * Check against steady-roll calculations: at Pr = 0.71, wavelength 2d and the shipped 32 nodes
 * across the layer, this model's Nu is within 0.5% of Clever & Busse's values for
 * Ra = 3000–10⁴ (as tabulated in fei2018, Table 1); convection.test.ts checks Ra = 5000.
 * The page states this figure, so keep the test if the grid changes.
 */

/** Critical Rayleigh number for rigid–rigid plates, dimensionless. Source: shan1997. */
export const RA_C = 1707.762;

/** Critical wavenumber for rigid–rigid plates, in units of 1/d (dimensionless). Source: shan1997. */
export const K_C = 3.117;

/** Default Prandtl number ν/κ, dimensionless (illustrative, air-like). */
export const DEFAULT_PRANDTL = 0.71;

/** Default grid width, lattice nodes (illustrative). */
export const DEFAULT_NX = 128;

/** Default grid height (layer depth d), lattice nodes (illustrative). */
export const DEFAULT_NY = 32;

/** Default thermal diffusivity, lattice units δx²/δt (numerical choice; see header). */
export const DEFAULT_KAPPA = 0.06;

/** Default slider position Ra/Ra_c, dimensionless (illustrative). */
export const DEFAULT_RATIO = 0.6;

/** Illustrative slider range for Ra/Ra_c, dimensionless. */
export const RATIO_RANGE = { min: 0.2, max: 5 } as const;

/** Default initial temperature perturbation, as a fraction of ΔT (illustrative). */
export const DEFAULT_AMPLITUDE = 0.01;

/** Lattice speed of sound c_s = 1/√3, δx/δt. */
export const LATTICE_SOUND_SPEED = 1 / Math.sqrt(3);

/** Smallest grid accepted, lattice nodes. */
export const MIN_NX = 8;
export const MIN_NY = 4;

/** Source keys (into src/data/sources.json). */
export const SOURCES = {
  rayleighNumber: "rayleigh1916",
  criticalRayleigh: "shan1997",
  method: "shan1997",
  forcing: "guo2002",
  thermalDissipation: "ahlers2009",
} as const;

export interface ConvectionOptions {
  /** grid width, lattice nodes (integer ≥ 8; default 128) */
  nx?: number;
  /** grid height = layer depth d, lattice nodes (integer ≥ 4; default 32) */
  ny?: number;
  /** Rayleigh number as a multiple of Ra_c, dimensionless (> 0; default 0.6) */
  ratio?: number;
  /** Prandtl number ν/κ, dimensionless (> 0; default 0.71) */
  prandtl?: number;
  /** thermal diffusivity, lattice units δx²/δt (in (0, 0.5]; default 0.06) */
  kappa?: number;
  /** seed for the initial perturbation (integer; default 1) */
  seed?: number;
  /** initial temperature perturbation, fraction of ΔT (≥ 0; default 0.01) */
  amplitude?: number;
}

export interface Convection {
  /** grid width, lattice nodes */
  readonly nx: number;
  /** grid height = layer depth d, lattice nodes */
  readonly ny: number;
  /** Prandtl number, dimensionless */
  readonly prandtl: number;
  /** thermal diffusivity, δx²/δt */
  readonly kappa: number;
  /** kinematic viscosity, δx²/δt */
  readonly nu: number;
  /** flow relaxation time, δt */
  readonly tau: number;
  /** temperature relaxation time, δt */
  readonly tauT: number;
  /** current Ra/Ra_c, dimensionless */
  readonly ratio: number;
  /** steps taken since the last reset */
  readonly steps: number;
  /** Advance n lattice steps (default 1). */
  step(n?: number): void;
  /** Change Ra/Ra_c in place, keeping the current field. */
  setRatio(ratio: number): void;
  /** Return to the conduction state plus a fresh seeded perturbation. */
  reset(seed?: number): void;
  /**
   * Add a small seeded temperature disturbance of the same shape as the initial one
   * (|θ'| ≤ amplitude, a fraction of ΔT), keeping the flow. Stands in for the ambient noise
   * of a real fluid, so a layer left at rest does not become unrealistically quiet.
   */
  perturb(amplitude: number): void;
  /** Layer-mean Nusselt number 1 + ⟨u_y θ⟩ d/(κ ΔT), dimensionless. */
  nusselt(): number;
  /** Mean kinetic energy per node, ½⟨|u|²⟩, (δx/δt)². */
  kineticEnergy(): number;
  /** Largest flow speed, δx/δt. */
  maxSpeed(): number;
  /** Total mass Σ f, lattice units. */
  mass(): number;
  /** ⟨|∇θ|²⟩ d²/ΔT², dimensionless: thermal dissipation over its conduction value. */
  thermalDissipationRatio(): number;
  /** Number of convection cells (rolls) across the box; 0 when the fluid is at rest. */
  cellCount(): number;
  /** Temperature, row-major (index y·nx + x, row 0 next to the hot plate), 0 cold … 1 hot. */
  temperature(out?: Float32Array): Float32Array;
  /** Velocity, interleaved (u_x, u_y) per node in the same order, δx/δt. */
  velocity(out?: Float32Array): Float32Array;
}

/** mulberry32: a small, fast, seeded PRNG returning numbers in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Number of convection cells across a periodic box: sign changes of the vertical velocity
 * along the mid-height row. Returns 0 when that row is (numerically) at rest.
 *
 * @param uy vertical velocity, row-major (y·nx + x), δx/δt
 * @param floor speed below which the row counts as at rest, δx/δt (default 1e-6)
 */
export function countCells(uy: ArrayLike<number>, nx: number, ny: number, floor = 1e-6): number {
  const row = Math.floor(ny / 2) * nx;
  let peak = 0;
  for (let x = 0; x < nx; x++) peak = Math.max(peak, Math.abs(uy[row + x]));
  if (peak < floor) return 0;
  // Ignore near-zero values so noise at a node crossing is not counted twice.
  const eps = 0.05 * peak;
  let last = 0;
  let first = 0;
  let changes = 0;
  for (let x = 0; x < nx; x++) {
    const v = uy[row + x];
    const s = v > eps ? 1 : v < -eps ? -1 : 0;
    if (s === 0) continue;
    if (first === 0) first = s;
    else if (s !== last) changes++;
    last = s;
  }
  if (first !== 0 && last !== first) changes++; // wrap-around
  return changes;
}

function checkInt(name: string, v: number, min: number) {
  if (!Number.isInteger(v) || v < min) {
    throw new RangeError(`${name} must be an integer ≥ ${min}, got ${v}`);
  }
}

function checkRatio(ratio: number) {
  if (!Number.isFinite(ratio) || ratio <= 0) {
    throw new RangeError(`ratio Ra/Ra_c must be a finite number > 0, got ${ratio}`);
  }
}

// D2Q9 weights (order: rest, +x, +y, −x, −y, +x+y, −x+y, −x−y, +x−y).
const W0 = 4 / 9;
const W1 = 1 / 9;
const W5 = 1 / 36;
// D2Q5 weights (rest, +x, +y, −x, −y), c_s² = 1/3.
const WT0 = 1 / 3;
const WT1 = 1 / 6;
const T_HOT = 1;
const T_COLD = 0;
const T_REF = 0.5;

/** Create a convection simulation in the conduction state plus a seeded perturbation. */
export function createConvection({
  nx = DEFAULT_NX,
  ny = DEFAULT_NY,
  ratio = DEFAULT_RATIO,
  prandtl = DEFAULT_PRANDTL,
  kappa = DEFAULT_KAPPA,
  seed = 1,
  amplitude = DEFAULT_AMPLITUDE,
}: ConvectionOptions = {}): Convection {
  checkInt("nx", nx, MIN_NX);
  checkInt("ny", ny, MIN_NY);
  checkRatio(ratio);
  if (!Number.isFinite(prandtl) || prandtl <= 0) {
    throw new RangeError(`prandtl must be a finite number > 0, got ${prandtl}`);
  }
  if (!Number.isFinite(kappa) || kappa <= 0 || kappa > 0.5) {
    throw new RangeError(`kappa must be in (0, 0.5] lattice units, got ${kappa}`);
  }
  if (!Number.isFinite(amplitude) || amplitude < 0) {
    throw new RangeError(`amplitude must be a finite number ≥ 0, got ${amplitude}`);
  }
  if (!Number.isFinite(seed)) throw new RangeError(`seed must be finite, got ${seed}`);

  const N = nx * ny;
  const H = ny;
  const nu = prandtl * kappa;
  const tau = 3 * nu + 0.5;
  const tauT = 3 * kappa + 0.5;
  const om = 1 / tau;
  const omT = 1 / tauT;
  const cf = 1 - 0.5 * om;

  let currentRatio = ratio;
  /** buoyancy g α ΔT in lattice units, δx/δt² (ΔT = 1) */
  let gb = 0;
  const setBuoyancy = () => {
    gb = (currentRatio * RA_C * nu * kappa) / (H * H * H);
  };
  setBuoyancy();

  let fA = new Float64Array(9 * N);
  let fB = new Float64Array(9 * N);
  let gA = new Float64Array(5 * N);
  let gB = new Float64Array(5 * N);
  const UX = new Float64Array(N);
  const UY = new Float64Array(N);
  const TT = new Float64Array(N);
  let steps = 0;
  let sumUyTheta = 0;
  let sumU2 = 0;

  let rand = mulberry32(seed);
  const pert = new Float64Array(N);

  /**
   * Fill `pert` with a disturbance: random amplitudes and phases for horizontal modes
   * n = 1 … 6, each shaped sin(π y/d) so it vanishes at the plates; |θ'| ≤ amplitude.
   */
  function disturbance(amplitude: number) {
    const modes = Math.max(1, Math.min(6, Math.floor(nx / 4)));
    const amp: number[] = [];
    const phase: number[] = [];
    let total = 0;
    for (let n = 0; n < modes; n++) {
      amp.push(0.2 + 0.8 * rand());
      phase.push(2 * Math.PI * rand());
      total += amp[n];
    }
    for (let y = 0; y < ny; y++) {
      const shape = (amplitude * Math.sin((Math.PI * (y + 0.5)) / H)) / total;
      for (let x = 0; x < nx; x++) {
        let p = 0;
        for (let n = 0; n < modes; n++) {
          p += amp[n] * Math.cos((2 * Math.PI * (n + 1) * x) / nx + phase[n]);
        }
        pert[y * nx + x] = shape * p;
      }
    }
  }

  function reset(newSeed: number = seed) {
    if (!Number.isFinite(newSeed)) throw new RangeError(`seed must be finite, got ${newSeed}`);
    seed = newSeed;
    rand = mulberry32(newSeed);
    disturbance(amplitude);
    // Hydrostatic density for the conduction profile: c_s² dρ/dy = g α (T − T₀).
    const phi = new Float64Array(ny);
    let phiMean = 0;
    for (let y = 0; y < ny; y++) {
      const s = y + 0.5;
      phi[y] = 0.5 * s - (s * s) / (2 * H);
      phiMean += phi[y] / ny;
    }
    for (let y = 0; y < ny; y++) {
      const s = y + 0.5;
      const base = 1 - s / H;
      const rho = 1 + 3 * gb * (phi[y] - phiMean);
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        const T = Math.min(1, Math.max(0, base + pert[i]));
        // The buffers hold post-collision populations. At rest (u = 0 with the Guo
        // velocity u = (Σ f e + F/2)/ρ) these carry momentum +F/2, so set that here.
        const vy = (0.5 * gb * (T - T_REF)) / rho;
        const usq = 1.5 * vy * vy;
        fA[i] = W0 * rho * (1 - usq);
        fA[N + i] = W1 * rho * (1 - usq);
        fA[2 * N + i] = W1 * rho * (1 + 3 * vy + 4.5 * vy * vy - usq);
        fA[3 * N + i] = W1 * rho * (1 - usq);
        fA[4 * N + i] = W1 * rho * (1 - 3 * vy + 4.5 * vy * vy - usq);
        fA[5 * N + i] = W5 * rho * (1 + 3 * vy + 4.5 * vy * vy - usq);
        fA[6 * N + i] = W5 * rho * (1 + 3 * vy + 4.5 * vy * vy - usq);
        fA[7 * N + i] = W5 * rho * (1 - 3 * vy + 4.5 * vy * vy - usq);
        fA[8 * N + i] = W5 * rho * (1 - 3 * vy + 4.5 * vy * vy - usq);
        gA[i] = WT0 * T;
        gA[N + i] = WT1 * T;
        gA[2 * N + i] = WT1 * T;
        gA[3 * N + i] = WT1 * T;
        gA[4 * N + i] = WT1 * T;
        UX[i] = 0;
        UY[i] = 0;
        TT[i] = T;
      }
    }
    steps = 0;
    sumUyTheta = 0;
    sumU2 = 0;
  }

  /**
   * One fused pull-stream and collide step: reads post-collision fA/gA, writes fB/gB.
   * The macroscopic fields are stored only when `store` is set (the last step of a call).
   */
  function stepOnce(store: boolean) {
    const F = fA;
    const G = gA;
    const Fo = fB;
    const Go = gB;
    const N2 = 2 * N;
    const N3 = 3 * N;
    const N4 = 4 * N;
    const N5 = 5 * N;
    const N6 = 6 * N;
    const N7 = 7 * N;
    const N8 = 8 * N;
    const g = gb;
    const wallHot = 2 * WT1 * T_HOT;
    const wallCold = 2 * WT1 * T_COLD;
    let sUT = 0;
    let sU2 = 0;
    for (let y = 0; y < ny; y++) {
      const row = y * nx;
      const rowB = row - nx;
      const rowT = row + nx;
      const bottom = y === 0;
      const top = y === ny - 1;
      for (let x = 0; x < nx; x++) {
        const xm = x === 0 ? nx - 1 : x - 1;
        const xp = x === nx - 1 ? 0 : x + 1;
        const i = row + x;

        // Stream (pull) with half-way bounce-back at the plates.
        const f0 = F[i];
        const f1 = F[N + row + xm];
        const f3 = F[N3 + row + xp];
        let f2: number, f5: number, f6: number, f4: number, f7: number, f8: number;
        let g2: number, g4: number;
        if (bottom) {
          f2 = F[N4 + i];
          f5 = F[N7 + i];
          f6 = F[N8 + i];
          g2 = wallHot - G[N4 + i];
        } else {
          f2 = F[N2 + rowB + x];
          f5 = F[N5 + rowB + xm];
          f6 = F[N6 + rowB + xp];
          g2 = G[N2 + rowB + x];
        }
        if (top) {
          f4 = F[N2 + i];
          f7 = F[N5 + i];
          f8 = F[N6 + i];
          g4 = wallCold - G[N2 + i];
        } else {
          f4 = F[N4 + rowT + x];
          f7 = F[N7 + rowT + xp];
          f8 = F[N8 + rowT + xm];
          g4 = G[N4 + rowT + x];
        }
        const g0 = G[i];
        const g1 = G[N + row + xm];
        const g3 = G[N3 + row + xp];

        // Moments.
        const rho = f0 + f1 + f2 + f3 + f4 + f5 + f6 + f7 + f8;
        const T = g0 + g1 + g2 + g3 + g4;
        const Fy = g * (T - T_REF);
        const inv = 1 / rho;
        const ux = (f1 - f3 + f5 - f6 - f7 + f8) * inv;
        const uy = (f2 - f4 + f5 + f6 - f7 - f8 + 0.5 * Fy) * inv;
        if (store) {
          UX[i] = ux;
          UY[i] = uy;
          TT[i] = T;
        }
        sUT += uy * (T - T_REF);
        const u2 = ux * ux + uy * uy;
        sU2 += u2;

        // Flow collision (BGK) with Guo forcing.
        const usq = 1.5 * u2;
        const r1 = W1 * rho;
        const r5 = W5 * rho;
        const s1 = cf * W1 * Fy;
        const s5 = cf * W5 * Fy;
        const a = ux + uy;
        const b = uy - ux;
        Fo[i] = f0 + om * (W0 * rho * (1 - usq) - f0) - cf * W0 * Fy * 3 * uy;
        Fo[N + i] = f1 + om * (r1 * (1 + 3 * ux + 4.5 * ux * ux - usq) - f1) - s1 * 3 * uy;
        Fo[N2 + i] = f2 + om * (r1 * (1 + 3 * uy + 4.5 * uy * uy - usq) - f2) + s1 * (3 + 6 * uy);
        Fo[N3 + i] = f3 + om * (r1 * (1 - 3 * ux + 4.5 * ux * ux - usq) - f3) - s1 * 3 * uy;
        Fo[N4 + i] = f4 + om * (r1 * (1 - 3 * uy + 4.5 * uy * uy - usq) - f4) + s1 * (6 * uy - 3);
        Fo[N5 + i] =
          f5 + om * (r5 * (1 + 3 * a + 4.5 * a * a - usq) - f5) + s5 * (3 - 3 * uy + 9 * a);
        Fo[N6 + i] =
          f6 + om * (r5 * (1 + 3 * b + 4.5 * b * b - usq) - f6) + s5 * (3 - 3 * uy + 9 * b);
        Fo[N7 + i] =
          f7 + om * (r5 * (1 - 3 * a + 4.5 * a * a - usq) - f7) + s5 * (-3 - 3 * uy + 9 * a);
        Fo[N8 + i] =
          f8 + om * (r5 * (1 - 3 * b + 4.5 * b * b - usq) - f8) + s5 * (-3 - 3 * uy + 9 * b);

        // Temperature collision (BGK), passive scalar.
        const t1 = WT1 * T;
        Go[i] = g0 + omT * (WT0 * T - g0);
        Go[N + i] = g1 + omT * (t1 * (1 + 3 * ux) - g1);
        Go[N2 + i] = g2 + omT * (t1 * (1 + 3 * uy) - g2);
        Go[N3 + i] = g3 + omT * (t1 * (1 - 3 * ux) - g3);
        Go[N4 + i] = g4 + omT * (t1 * (1 - 3 * uy) - g4);
      }
    }
    fA = Fo;
    fB = F;
    gA = Go;
    gB = G;
    sumUyTheta = sUT;
    sumU2 = sU2;
    steps++;
  }

  /**
   * The stored post-collision populations carry momentum ρu + F/2 (Guo scheme). When the
   * force at a node changes by dFy without the flow changing, shift that momentum by dFy/2
   * (f_i += (3/2) w_i e_iy dFy: no mass change). Without this, an abrupt change of Ra or
   * of T excites an undamped period-two checkerboard mode of the lattice.
   */
  function shiftMomentum(i: number, dFy: number) {
    const a1 = 1.5 * W1 * dFy;
    const a5 = 1.5 * W5 * dFy;
    fA[2 * N + i] += a1;
    fA[4 * N + i] -= a1;
    fA[5 * N + i] += a5;
    fA[6 * N + i] += a5;
    fA[7 * N + i] -= a5;
    fA[8 * N + i] -= a5;
  }

  reset(seed);

  return {
    nx,
    ny,
    prandtl,
    kappa,
    nu,
    tau,
    tauT,
    get ratio() {
      return currentRatio;
    },
    get steps() {
      return steps;
    },
    step(n = 1) {
      if (!Number.isInteger(n) || n < 0) {
        throw new RangeError(`step count must be an integer ≥ 0, got ${n}`);
      }
      for (let k = 0; k < n; k++) stepOnce(k === n - 1);
    },
    setRatio(r: number) {
      checkRatio(r);
      const old = gb;
      currentRatio = r;
      setBuoyancy();
      const dg = gb - old;
      if (dg !== 0) for (let i = 0; i < N; i++) shiftMomentum(i, dg * (TT[i] - T_REF));
    },
    reset,
    perturb(a: number) {
      if (!Number.isFinite(a) || a < 0) {
        throw new RangeError(`amplitude must be a finite number ≥ 0, got ${a}`);
      }
      disturbance(a);
      // Adding w_i θ' to every temperature population raises T by θ' and keeps the rest.
      for (let i = 0; i < N; i++) {
        const d = pert[i];
        gA[i] += WT0 * d;
        gA[N + i] += WT1 * d;
        gA[2 * N + i] += WT1 * d;
        gA[3 * N + i] += WT1 * d;
        gA[4 * N + i] += WT1 * d;
        TT[i] += d;
        shiftMomentum(i, gb * d);
      }
    },
    nusselt() {
      return 1 + ((sumUyTheta / N) * H) / kappa;
    },
    kineticEnergy() {
      return (0.5 * sumU2) / N;
    },
    maxSpeed() {
      let m = 0;
      for (let i = 0; i < N; i++) m = Math.max(m, UX[i] * UX[i] + UY[i] * UY[i]);
      return Math.sqrt(m);
    },
    mass() {
      let m = 0;
      for (let k = 0; k < 9 * N; k++) m += fA[k];
      return m;
    },
    thermalDissipationRatio() {
      // Staggered differences: horizontal (periodic) and vertical between rows, plus the
      // half-cells between the outer rows and the plates (distance ½).
      let sx = 0;
      let sy = 0;
      for (let y = 0; y < ny; y++) {
        const row = y * nx;
        for (let x = 0; x < nx; x++) {
          const d = TT[row + (x === nx - 1 ? 0 : x + 1)] - TT[row + x];
          sx += d * d;
          if (y < ny - 1) {
            const e = TT[row + nx + x] - TT[row + x];
            sy += e * e;
          }
        }
      }
      for (let x = 0; x < nx; x++) {
        const lo = (TT[x] - T_HOT) / 0.5;
        const hi = (T_COLD - TT[(ny - 1) * nx + x]) / 0.5;
        sy += 0.5 * (lo * lo + hi * hi);
      }
      return ((sx + sy) / N) * H * H;
    },
    cellCount() {
      // Floor: 1e-3 of the diffusive velocity κ/d, so only real flow counts.
      return countCells(UY, nx, ny, (1e-3 * kappa) / H);
    },
    temperature(out = new Float32Array(N)) {
      for (let i = 0; i < N; i++) out[i] = TT[i];
      return out;
    },
    velocity(out = new Float32Array(2 * N)) {
      for (let i = 0; i < N; i++) {
        out[2 * i] = UX[i];
        out[2 * i + 1] = UY[i];
      }
      return out;
    },
  };
}

export interface SteadyOptions {
  /** convergence tolerance on the change in Nu per window, dimensionless (default 1e-5) */
  tolerance?: number;
  /** steps per convergence check, δt (default 5% of the diffusion time d²/κ) */
  window?: number;
  /** minimum steps before conduction may be declared steady, δt (default d²/κ) */
  minSteps?: number;
  /** give up after this many steps, δt (default 40 d²/κ) */
  maxSteps?: number;
}

export interface SteadyResult {
  /** steps taken by this call, δt */
  steps: number;
  /** true if the convergence test passed before maxSteps */
  converged: boolean;
}

/**
 * Step until the flow is steady: over one window, Nu changes by less than `tolerance` and
 * either the kinetic energy changes by less than 10 × tolerance (relative), or it is falling
 * with Nu within 10 × tolerance of 1 (relaxing to conduction). Deterministic.
 */
export function runToSteady(sim: Convection, opts: SteadyOptions = {}): SteadyResult {
  const td = (sim.ny * sim.ny) / sim.kappa;
  const tolerance = opts.tolerance ?? 1e-5;
  const window = Math.max(1, Math.round(opts.window ?? 0.05 * td));
  const minSteps = opts.minSteps ?? Math.round(td);
  const maxSteps = opts.maxSteps ?? Math.round(40 * td);
  let taken = 0;
  let nu0 = sim.nusselt();
  let ke0 = sim.kineticEnergy();
  while (taken < maxSteps) {
    sim.step(window);
    taken += window;
    const nu1 = sim.nusselt();
    const ke1 = sim.kineticEnergy();
    const dNu = Math.abs(nu1 - nu0);
    const rel = ke1 > 0 ? (ke1 - ke0) / ke1 : 0;
    nu0 = nu1;
    ke0 = ke1;
    if (dNu >= tolerance) continue;
    if (Math.abs(rel) < 10 * tolerance) return { steps: taken, converged: true };
    if (rel < 0 && nu1 - 1 < 10 * tolerance && taken >= minSteps) {
      return { steps: taken, converged: true };
    }
  }
  return { steps: taken, converged: false };
}
