/// <reference lib="webworker" />
// Ch 2: runs the convection model off the main thread and posts frames to Convection.svelte.
//
// Messages in (ConvectionIn):
//   init {ratio, seed, tracers, steadyMode}  create the model (must come first)
//   setRatio {ratio}                          change Ra/Ra_c in place (field kept)
//   play / pause                              user play state
//   visible {visible}                         pause while the view is off screen or hidden
//   reset {seed}                              conduction state plus a fresh perturbation
//   runToSteady                               reduced motion: step until steady, then post one frame
//   ack {buffer?}                             the view drew the last frame (returns its buffer)
// Messages out (ConvectionOut): frame {...}, busy {busy}.
//
// Frames are posted only after the previous one was acknowledged, so the rate follows the
// display (at most ~60 Hz) and a slow main thread never builds up a queue.
import { createConvection, runToSteady, type Convection } from "../models/convection";

export type ConvectionIn =
  | { type: "init"; ratio: number; seed: number; tracers: number; steadyMode: boolean }
  | { type: "setRatio"; ratio: number }
  | { type: "play" }
  | { type: "pause" }
  | { type: "visible"; visible: boolean }
  | { type: "reset"; seed: number }
  | { type: "runToSteady" }
  | { type: "ack"; buffer?: ArrayBuffer };

export interface ConvectionFrame {
  type: "frame";
  nx: number;
  ny: number;
  /** temperature, row-major, row 0 next to the hot plate, 0 cold … 1 hot */
  temperature: Float32Array;
  /** tracer positions (x, y) in lattice units: x ∈ [0, nx), y ∈ [−½, ny − ½] from the hot plate */
  tracers: Float32Array;
  /** layer-mean Nusselt number, dimensionless */
  nu: number;
  /** thermal dissipation (entropy production from heat flow) ÷ its conduction value, dimensionless */
  dissipation: number;
  /** mean kinetic energy, lattice units */
  ke: number;
  /** current Ra/Ra_c */
  ratio: number;
  /** steps since the last reset */
  steps: number;
  /** convection cells across the box (0 at rest) */
  cells: number;
  /** recent simulation speed, steps per second */
  stepsPerSecond: number;
  /** reduced-motion mode: whether the steady-state search converged (undefined when animating) */
  steady?: boolean;
}

export type ConvectionOut = ConvectionFrame | { type: "busy"; busy: boolean };

const scope = self as unknown as DedicatedWorkerGlobalScope;

/** Target wall time of one chunk of work before yielding to the message queue, ms. */
const CHUNK_MS = 8;
/** Minimum interval between frames, ms. */
const FRAME_MS = 1000 / 60 - 1;
/** Steady-state search: give up after this many diffusion times d²/κ. */
const STEADY_MAX_TD = 8;
/** Steady-state search: relative change in Nu per check window below which it stops. The
 * readouts show two decimals, so this is looser than runToSteady's default. */
const STEADY_TOLERANCE = 1e-4;
/**
 * Ambient noise (illustrative): every NOISE_EVERY_TD diffusion times, add a disturbance of
 * at most NOISE_AMPLITUDE ΔT. A real fluid is never perfectly still; without this, a layer
 * left below onset decays towards round-off and takes far longer to convect when pushed
 * above it. At this level the disturbance is invisible in the colour map (1/255 ≈ 0.004).
 */
const NOISE_AMPLITUDE = 5e-4;
const NOISE_EVERY_TD = 0.1;

let sim: Convection | null = null;
let playing = true;
let visible = true;
let steadyMode = false;
let steadyRun: { nu0: number; ke0: number; taken: number; inWindow: number } | null = null;
let awaitingAck = false;
let pendingFrame = false;
let lastPost = 0;
let batch = 20;
let sinceNoise = 0;
let spsSteps = 0;
let spsStart = 0;
let stepsPerSecond = 0;

let tracers = new Float32Array(0);
let vel = new Float32Array(0);
const pool: ArrayBuffer[] = [];
let rand = Math.random;

// Zero-delay scheduling (setTimeout(0) is clamped to 4 ms when nested).
const channel = new MessageChannel();
let scheduled = false;
channel.port1.onmessage = () => {
  scheduled = false;
  tick();
};
function schedule() {
  if (!scheduled) {
    scheduled = true;
    channel.port2.postMessage(0);
  }
}

function seedTracers(seed: number) {
  if (!sim) return;
  let a = (seed * 2654435761) >>> 0;
  rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let k = 0; k < tracers.length; k += 2) {
    tracers[k] = rand() * sim.nx;
    tracers[k + 1] = -0.4 + rand() * (sim.ny - 0.2);
  }
}

/** Bilinear velocity at (x, y) in lattice units, falling to zero at the plates (y = −½, ny − ½). */
function sample(x: number, y: number, out: number[]) {
  const s = sim!;
  const nx = s.nx;
  const ny = s.ny;
  let scale = 1;
  let yy = y;
  if (yy < 0) {
    scale = Math.max(0, 1 + 2 * yy);
    yy = 0;
  } else if (yy > ny - 1) {
    scale = Math.max(0, 1 - 2 * (yy - (ny - 1)));
    yy = ny - 1;
  }
  const x0f = Math.floor(x);
  const fx = x - x0f;
  const x0 = ((x0f % nx) + nx) % nx;
  const x1 = x0 === nx - 1 ? 0 : x0 + 1;
  const y0 = Math.min(ny - 2, Math.floor(yy));
  const fy = yy - y0;
  const i00 = 2 * (y0 * nx + x0);
  const i10 = 2 * (y0 * nx + x1);
  const i01 = 2 * ((y0 + 1) * nx + x0);
  const i11 = 2 * ((y0 + 1) * nx + x1);
  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;
  out[0] = scale * (w00 * vel[i00] + w10 * vel[i10] + w01 * vel[i01] + w11 * vel[i11]);
  out[1] =
    scale * (w00 * vel[i00 + 1] + w10 * vel[i10 + 1] + w01 * vel[i01 + 1] + w11 * vel[i11 + 1]);
}

const k1 = [0, 0];
const k2 = [0, 0];
/** Advect tracers through `dt` steps of the current velocity field (midpoint rule, substeps ≤ ½ cell). */
function advect(dt: number) {
  if (!sim || tracers.length === 0) return;
  sim.velocity(vel);
  let vmax = 0;
  for (let k = 0; k < vel.length; k++) vmax = Math.max(vmax, Math.abs(vel[k]));
  const sub = Math.max(1, Math.ceil((vmax * dt) / 0.5));
  const h = dt / sub;
  const nx = sim.nx;
  const top = sim.ny - 0.5;
  for (let k = 0; k < tracers.length; k += 2) {
    let x = tracers[k];
    let y = tracers[k + 1];
    for (let s = 0; s < sub; s++) {
      sample(x, y, k1);
      sample(x + 0.5 * h * k1[0], y + 0.5 * h * k1[1], k2);
      x += h * k2[0];
      y += h * k2[1];
    }
    x = ((x % nx) + nx) % nx;
    y = Math.min(top - 0.05, Math.max(-0.45, y));
    tracers[k] = x;
    tracers[k + 1] = y;
  }
}

function post(steady?: boolean) {
  if (!sim) return;
  const n = sim.nx * sim.ny;
  let buf = pool.pop();
  if (!buf || buf.byteLength !== 4 * n) buf = new ArrayBuffer(4 * n);
  const temperature = sim.temperature(new Float32Array(buf));
  const tr = tracers.slice();
  const frame: ConvectionFrame = {
    type: "frame",
    nx: sim.nx,
    ny: sim.ny,
    temperature,
    tracers: tr,
    nu: sim.nusselt(),
    dissipation: sim.thermalDissipationRatio(),
    ke: sim.kineticEnergy(),
    ratio: sim.ratio,
    steps: sim.steps,
    cells: sim.cellCount(),
    stepsPerSecond,
    steady,
  };
  scope.postMessage(frame, [temperature.buffer, tr.buffer]);
  awaitingAck = true;
  pendingFrame = false;
  lastPost = performance.now();
}

function countSteps(n: number, now: number) {
  spsSteps += n;
  if (now - spsStart > 500) {
    stepsPerSecond = (1000 * spsSteps) / (now - spsStart);
    spsSteps = 0;
    spsStart = now;
  }
}

/** Animated mode: run for about CHUNK_MS, advecting tracers per batch. */
function tickAnimated() {
  const s = sim!;
  const t0 = performance.now();
  let done = 0;
  let now = t0;
  const noiseEvery = (NOISE_EVERY_TD * s.ny * s.ny) / s.kappa;
  while (now - t0 < CHUNK_MS) {
    s.step(batch);
    advect(batch);
    done += batch;
    sinceNoise += batch;
    if (sinceNoise >= noiseEvery) {
      sinceNoise = 0;
      s.perturb(NOISE_AMPLITUDE);
    }
    now = performance.now();
  }
  // Adapt the batch so one batch takes about 2 ms (keeps tracer steps short).
  const msPerStep = (now - t0) / done;
  batch = Math.max(5, Math.min(400, Math.round(2 / Math.max(msPerStep, 1e-4))));
  countSteps(done, now);
  pendingFrame = true;
}

/** Reduced-motion mode: the same convergence test as runToSteady, in chunks. */
function tickSteady() {
  const s = sim!;
  const run = steadyRun!;
  const td = (s.ny * s.ny) / s.kappa;
  const window = Math.round(0.05 * td);
  const tolerance = STEADY_TOLERANCE;
  const t0 = performance.now();
  let now = t0;
  let done = 0;
  while (now - t0 < CHUNK_MS) {
    const n = Math.min(batch, window - run.inWindow);
    s.step(n);
    done += n;
    run.inWindow += n;
    run.taken += n;
    now = performance.now();
    if (run.inWindow < window) continue;
    run.inWindow = 0;
    const nu1 = s.nusselt();
    const ke1 = s.kineticEnergy();
    const rel = ke1 > 0 ? (ke1 - run.ke0) / ke1 : 0;
    const dNu = Math.abs(nu1 - run.nu0);
    run.nu0 = nu1;
    run.ke0 = ke1;
    const converged =
      dNu < tolerance &&
      (Math.abs(rel) < 10 * tolerance || (rel < 0 && nu1 - 1 < 10 * tolerance && run.taken >= td));
    if (converged || run.taken >= STEADY_MAX_TD * td) {
      steadyRun = null;
      countSteps(done, now);
      // Tracers are hidden in this mode; no advection.
      scope.postMessage({ type: "busy", busy: false } satisfies ConvectionOut);
      post(converged);
      return;
    }
  }
  const msPerStep = (now - t0) / Math.max(done, 1);
  batch = Math.max(10, Math.min(2000, Math.round(2 / Math.max(msPerStep, 1e-4))));
  countSteps(done, now);
}

function tick() {
  if (!sim || !visible) return;
  if (steadyMode) {
    if (!steadyRun) return;
    tickSteady();
    if (steadyRun) schedule();
    return;
  }
  if (!playing) return;
  tickAnimated();
  if (pendingFrame && !awaitingAck && performance.now() - lastPost >= FRAME_MS) post();
  schedule();
}

function startSteady() {
  if (!sim) return;
  // One small disturbance, so a state above onset always has something to grow from.
  sim.perturb(2 * NOISE_AMPLITUDE);
  steadyRun = { nu0: sim.nusselt(), ke0: sim.kineticEnergy(), taken: 0, inWindow: 0 };
  scope.postMessage({ type: "busy", busy: true } satisfies ConvectionOut);
  schedule();
}

scope.onmessage = (e: MessageEvent<ConvectionIn>) => {
  const m = e.data;
  switch (m.type) {
    case "init":
      sim = createConvection({ ratio: m.ratio, seed: m.seed });
      steadyMode = m.steadyMode;
      tracers = new Float32Array(2 * m.tracers);
      vel = new Float32Array(2 * sim.nx * sim.ny);
      seedTracers(m.seed);
      spsStart = performance.now();
      post();
      if (steadyMode) startSteady();
      else schedule();
      break;
    case "setRatio":
      sim?.setRatio(m.ratio);
      if (steadyMode && steadyRun) startSteady();
      break;
    case "play":
      playing = true;
      schedule();
      break;
    case "pause":
      playing = false;
      break;
    case "visible":
      visible = m.visible;
      spsStart = performance.now();
      spsSteps = 0;
      schedule();
      break;
    case "reset":
      if (!sim) break;
      sim.reset(m.seed);
      seedTracers(m.seed);
      if (steadyMode) startSteady();
      else {
        // Show the fresh perturbation at once, even while paused.
        if (!awaitingAck) post();
        else pendingFrame = true;
        schedule();
      }
      break;
    case "runToSteady":
      if (steadyMode) startSteady();
      else if (sim) {
        runToSteady(sim);
        post(true);
      }
      break;
    case "ack":
      awaitingAck = false;
      if (m.buffer) pool.push(m.buffer);
      if (pendingFrame && (!playing || steadyMode)) post();
      break;
  }
};
