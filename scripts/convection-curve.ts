/**
 * Offline: the heat-flux curve Nu(Ra/Ra_c) of the Ch 2 convection model.
 *
 * Runs src/models/convection.ts at the shipped settings (128 × 32, Pr = 0.71, seed 1) from
 * the conduction state plus the default seeded perturbation to a steady state at each
 * ratio, and writes src/data/convection-curve.json for the view's Nu-vs-Ra panel.
 * Each point starts afresh (no continuation), so any single point can be re-run on its own;
 * convection.test.ts re-runs the 3 Ra_c point and checks it matches.
 *
 * Run with: npm run convection:curve   (Node ≥ 22.18 runs TypeScript directly)
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_AMPLITUDE,
  DEFAULT_KAPPA,
  DEFAULT_NX,
  DEFAULT_NY,
  DEFAULT_PRANDTL,
  createConvection,
  runToSteady,
  type SteadyOptions,
} from "../src/models/convection.ts";

const RATIOS = [0.2, 0.5, 0.8, 0.95, 1.05, 1.1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
const SEED = 1;
const STEADY: Required<SteadyOptions> = {
  tolerance: 1e-5,
  window: Math.round((0.05 * DEFAULT_NY * DEFAULT_NY) / DEFAULT_KAPPA),
  minSteps: Math.round((DEFAULT_NY * DEFAULT_NY) / DEFAULT_KAPPA),
  maxSteps: Math.round((60 * DEFAULT_NY * DEFAULT_NY) / DEFAULT_KAPPA),
};

const points = RATIOS.map((ratio) => {
  const t0 = performance.now();
  const sim = createConvection({ ratio, prandtl: DEFAULT_PRANDTL, seed: SEED });
  const { steps, converged } = runToSteady(sim, STEADY);
  const nu = sim.nusselt();
  // Below onset the residual flow is still decaying when the run stops; report no cells.
  const cells = nu > 1.01 ? sim.cellCount() : 0;
  const secs = (performance.now() - t0) / 1000;
  console.log(
    `Ra/Ra_c ${ratio.toFixed(2)}: Nu ${nu.toFixed(4)}, ${cells} cells, ${steps} steps` +
      `${converged ? "" : " (NOT converged)"}, ${secs.toFixed(1)} s`,
  );
  if (!converged) throw new Error(`no steady state at Ra/Ra_c = ${ratio}`);
  return { ratio, nu: Math.round(nu * 1e5) / 1e5, cells };
});

const out = {
  description:
    "Steady Nusselt number vs Ra/Ra_c computed by src/models/convection.ts (2-D thermal lattice Boltzmann).",
  resolution: { nx: DEFAULT_NX, ny: DEFAULT_NY },
  pr: DEFAULT_PRANDTL,
  kappa: DEFAULT_KAPPA,
  amplitude: DEFAULT_AMPLITUDE,
  seed: SEED,
  steady: STEADY,
  points,
  generatedBy: "scripts/convection-curve.ts (npm run convection:curve)",
};

const path = fileURLToPath(new URL("../src/data/convection-curve.json", import.meta.url));
writeFileSync(path, JSON.stringify(out, null, 2) + "\n");
console.log(`wrote ${path}`);
