<script lang="ts">
  // Ch 2 view: Rayleigh–Bénard convection. Layout follows mockups/ch2.html (right panel).
  // The model runs in a Web Worker (convection.worker.ts); this view only draws its frames.
  // The view imports the model; the model never imports the view.
  import { onMount } from "svelte";
  import { DEFAULT_RATIO, RATIO_RANGE, RA_C, SOURCES } from "../models/convection";
  import type { ConvectionFrame, ConvectionIn, ConvectionOut } from "./convection.worker";
  import curve from "../data/convection-curve.json";
  import sources from "../data/sources.json";

  interface Props {
    /** initial Ra/Ra_c, dimensionless (default 0.6, illustrative) */
    initialRatio?: number;
  }

  let { initialRatio = DEFAULT_RATIO }: Props = $props();

  const uid = $props.id();

  // svelte-ignore state_referenced_locally
  let ratio = $state(initialRatio);
  let playing = $state(true);
  let reducedMotion = $state(false);
  let busy = $state(false);
  /** Seconds since the reduced-motion steady-state search started (shown as progress). */
  let busySeconds = $state(0);
  $effect(() => {
    if (!busy) return;
    busySeconds = 0;
    const id = setInterval(() => (busySeconds += 1), 1000);
    return () => clearInterval(id);
  });
  let userActed = false;

  /** Number of fluid tracers drawn over the field. */
  const TRACERS = 150;
  /** Regime threshold: convection when the layer-mean Nu exceeds this. */
  const NU_CONVECTING = 1.01;
  /** Readouts and labels refresh at most this often, ms (the canvas redraws every frame). */
  const READOUT_MS = 150;

  // Readouts (throttled copies of the latest frame).
  let nu = $state(1);
  let dissipation = $state(1);
  let cells = $state(0);
  let liveRatio = $state(initialRatio);
  let stepsPerSecond = $state(0);
  let steps = $state(0);
  let steady = $state<boolean | undefined>(undefined);

  const convecting = $derived(nu > NU_CONVECTING);
  const regime = $derived(convecting ? "Convection" : "Conduction");

  const cite = (key: keyof typeof sources) => sources[key].short;

  function fmt(v: number, digits: number): string {
    return Number.isFinite(v) ? v.toFixed(digits) : "–";
  }

  // ---- Worker -------------------------------------------------------------------------
  let worker: Worker | null = null;
  let seed = 1;
  const send = (m: ConvectionIn, transfer: Transferable[] = []) => worker?.postMessage(m, transfer);

  // ---- Drawing ------------------------------------------------------------------------
  let canvas: HTMLCanvasElement | undefined = $state();
  let fieldW = $state(0);
  let fieldH = $state(0);
  let latest: ConvectionFrame | null = null;
  let lastT: Float32Array | null = null;
  let lastTracers: Float32Array | null = null;
  let gridNx = 0;
  let gridNy = 0;
  let off: HTMLCanvasElement | null = null;
  let image: ImageData | null = null;
  let raf = 0;
  let lastReadout = 0;

  // Diverging colour map, cold blue → muted purple → hot red; the mid-tone is dark enough
  // for white tracers to stay visible everywhere.
  const STOPS: [number, number, number][] = [
    [43, 79, 150],
    [128, 84, 128],
    [206, 76, 52],
  ];
  const LUT = new Uint8ClampedArray(256 * 3);
  for (let k = 0; k < 256; k++) {
    const t = k / 255;
    const s = t < 0.5 ? 0 : 1;
    const f = t < 0.5 ? t * 2 : (t - 0.5) * 2;
    for (let c = 0; c < 3; c++) {
      LUT[3 * k + c] = Math.round(STOPS[s][c] + (STOPS[s + 1][c] - STOPS[s][c]) * f);
    }
  }
  const legendGradient = `linear-gradient(to right, ${STOPS.map((c) => `rgb(${c.join(",")})`).join(", ")})`;

  function draw() {
    raf = 0;
    if (latest) {
      const f = latest;
      latest = null;
      if (!lastT || lastT.length !== f.temperature.length)
        lastT = new Float32Array(f.temperature.length);
      lastT.set(f.temperature);
      lastTracers = f.tracers;
      gridNx = f.nx;
      gridNy = f.ny;
      // Return the buffer for reuse; the worker posts the next frame after this.
      send({ type: "ack", buffer: f.temperature.buffer as ArrayBuffer }, [f.temperature.buffer]);
      const now = performance.now();
      if (now - lastReadout > READOUT_MS || f.steady !== undefined) {
        lastReadout = now;
        nu = f.nu;
        dissipation = f.dissipation;
        cells = f.cells;
        liveRatio = f.ratio;
        stepsPerSecond = f.stepsPerSecond;
        steps = f.steps;
        steady = f.steady;
      }
    }
    paint();
  }

  function paint() {
    if (!canvas || !lastT || fieldW <= 0 || fieldH <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const pw = Math.round(fieldW * dpr);
    const ph = Math.round(fieldH * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (!off || off.width !== gridNx || off.height !== gridNy) {
      off = document.createElement("canvas");
      off.width = gridNx;
      off.height = gridNy;
      image = new ImageData(gridNx, gridNy);
    }
    const px = image!.data;
    // Row 0 of the model is next to the hot (bottom) plate: flip vertically.
    for (let y = 0; y < gridNy; y++) {
      const src = y * gridNx;
      let dst = 4 * (gridNy - 1 - y) * gridNx;
      for (let x = 0; x < gridNx; x++) {
        const t = lastT[src + x];
        const k = 3 * Math.max(0, Math.min(255, Math.round(t * 255)));
        px[dst] = LUT[k];
        px[dst + 1] = LUT[k + 1];
        px[dst + 2] = LUT[k + 2];
        px[dst + 3] = 255;
        dst += 4;
      }
    }
    off.getContext("2d")!.putImageData(image!, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(off, 0, 0, fieldW, fieldH);

    if (!reducedMotion && lastTracers) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      const sx = fieldW / gridNx;
      const sy = fieldH / gridNy;
      const r = fieldW < 500 ? 1.6 : 2;
      for (let k = 0; k < lastTracers.length; k += 2) {
        const x = (lastTracers[k] + 0.5) * sx;
        const y = fieldH - (lastTracers[k + 1] + 0.5) * sy;
        ctx.fillRect(x - r / 2, y - r / 2, r, r);
      }
    }
  }

  function onFrame(e: MessageEvent<ConvectionOut>) {
    const m = e.data;
    if (m.type === "busy") {
      busy = m.busy;
      return;
    }
    if (latest) {
      // An undrawn frame is replaced; hand its buffer straight back.
      send({ type: "ack", buffer: latest.temperature.buffer as ArrayBuffer }, [
        latest.temperature.buffer,
      ]);
    }
    latest = m;
    if (!raf) raf = requestAnimationFrame(draw);
  }

  // Redraw the last frame when the canvas is resized.
  $effect(() => {
    void fieldW;
    void fieldH;
    paint();
  });

  onMount(() => {
    const wide = window.matchMedia("(min-width: 800px)");
    fixedHeight = wide.matches;
    const onWide = () => (fixedHeight = wide.matches);
    wide.addEventListener("change", onWide);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion = mq.matches;

    worker = new Worker(new URL("./convection.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = onFrame;
    send({ type: "init", ratio, seed, tracers: TRACERS, steadyMode: reducedMotion });

    const onMotion = () => {
      reducedMotion = mq.matches;
      // Re-create the worker in the new mode, keeping the slider position.
      worker?.terminate();
      latest = null;
      busy = false;
      worker = new Worker(new URL("./convection.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = onFrame;
      send({ type: "init", ratio, seed, tracers: TRACERS, steadyMode: reducedMotion });
      if (!reducedMotion && !playing) send({ type: "pause" });
    };
    mq.addEventListener("change", onMotion);

    // Do not burn CPU while the model is off screen or the tab is hidden.
    let onScreen = true;
    const updateVisible = () =>
      send({ type: "visible", visible: onScreen && document.visibilityState === "visible" });
    const io = new IntersectionObserver((entries) => {
      onScreen = entries.some((en) => en.isIntersecting);
      updateVisible();
    });
    if (canvas) io.observe(canvas);
    document.addEventListener("visibilitychange", updateVisible);

    return () => {
      mq.removeEventListener("change", onMotion);
      wide.removeEventListener("change", onWide);
      io.disconnect();
      document.removeEventListener("visibilitychange", updateVisible);
      if (raf) cancelAnimationFrame(raf);
      worker?.terminate();
      worker = null;
    };
  });

  function onSlider(e: Event & { currentTarget: HTMLInputElement }) {
    userActed = true;
    ratio = e.currentTarget.valueAsNumber;
    send({ type: "setRatio", ratio });
    if (reducedMotion) send({ type: "runToSteady" });
  }

  function togglePlay() {
    userActed = true;
    playing = !playing;
    send({ type: playing ? "play" : "pause" });
  }

  function reset() {
    userActed = true;
    seed += 1;
    send({ type: "reset", seed });
  }

  // ---- Heat-flux panel ------------------------------------------------------------------
  let plotW = $state(0);
  let plotH = $state(0);
  const pw = $derived(plotW > 0 ? plotW : 300);
  const ph = $derived(plotH > 0 ? plotH : 200);
  const M = { l: 40, r: 12, t: 22, b: 30 };
  const X_MAX = RATIO_RANGE.max;
  const NU_MAX = Math.ceil((Math.max(...curve.points.map((p) => p.nu)) + 0.1) * 4) / 4;
  const xOf = (r: number) => M.l + ((pw - M.l - M.r) * Math.min(Math.max(r, 0), X_MAX)) / X_MAX;
  const yOf = (n: number) =>
    ph - M.b - ((ph - M.t - M.b) * (Math.min(Math.max(n, 1), NU_MAX) - 1)) / (NU_MAX - 1);
  const X_TICKS = [0, 1, 2, 3, 4, 5];
  const Y_TICKS = Array.from({ length: Math.floor((NU_MAX - 1) * 2) + 1 }, (_, i) => 1 + i / 2);
  const curvePath = $derived(
    curve.points
      .map((p, i) => `${i ? "L" : "M"}${xOf(p.ratio).toFixed(1)},${yOf(p.nu).toFixed(1)}`)
      .join(""),
  );

  // ---- Layout: field and panel side by side only if the panel is wide and short ----------
  let panelsW = $state(0);
  let panelsH = $state(0);
  const beside = $derived(panelsW >= 800 && panelsW > 2.6 * panelsH);
  /** Smallest height the heat-flux plot is given when stacked below the field, px. */
  const PLOT_MIN = 120;
  /** Plate labels, legend and gaps around the field, px. */
  const FIELD_CHROME = 52;
  // Desktop: the page fills the window, so the panels' height is fixed by the window. When
  // stacked, cap the field's width so that field + plot fit; the field keeps its 4:1 shape.
  let fixedHeight = $state(false);
  const fieldMaxW = $derived(
    fixedHeight && !beside && panelsH > 0
      ? Math.max(240, 4 * (panelsH - 8 - PLOT_MIN - FIELD_CHROME))
      : undefined,
  );

  // ---- Text alternatives -------------------------------------------------------------------
  const cellText = $derived(convecting && cells > 0 ? `, ${cells} rolls (${cells / 2} pairs)` : "");
  const ariaLabel = $derived(
    `Temperature field of the fluid layer, hot plate at the bottom, cold plate at the top. ` +
      (busy
        ? `Computing the steady state for Ra/Ra_c ${fmt(ratio, 2)}; showing the previous one. `
        : "") +
      `Ra/Ra_c ${fmt(liveRatio, 2)}. Regime: ${regime.toLowerCase()}${cellText}. ` +
      `Heat flux Nu ${fmt(nu, 2)}` +
      (convecting ? "." : ": heat crosses by conduction alone and the fluid is still."),
  );
  const plotLabel = $derived(
    `Line chart of heat flux, Nu, against Ra/Ra_c, computed by this model for four rolls: Nu ` +
      `is 1 below the onset at Ra/Ra_c = 1 and rises to ` +
      `${fmt(curve.points[curve.points.length - 1].nu, 2)} at 5. ` +
      `Live point: Ra/Ra_c ${fmt(liveRatio, 2)}, Nu ${fmt(nu, 2)}.`,
  );

  // Screen readers: announce once the state has settled (text unchanged for 1.5 s), and only
  // after the reader has interacted. Visible readouts are not live regions.
  const summary = $derived(
    `Ra over Ra c ${fmt(liveRatio, 2)}. ${regime}${cellText}. Heat flux Nu ${fmt(nu, 2)}; ` +
      `entropy production ${fmt(dissipation, 2)} times its conduction value.`,
  );
  let spoken = $state("");
  $effect(() => {
    const text = summary;
    if (!userActed) return;
    const id = setTimeout(() => (spoken = text), 1500);
    return () => clearTimeout(id);
  });
</script>

<div
  class="cv"
  data-steps={steps}
  data-steps-per-second={Math.round(stepsPerSecond)}
  data-nu={fmt(nu, 4)}
  data-cells={convecting ? cells : 0}
>
  <div class="slider">
    <label for="{uid}-ratio">Temperature difference, as Ra / Ra<sub>c</sub></label>
    <input
      id="{uid}-ratio"
      type="range"
      min={RATIO_RANGE.min}
      max={RATIO_RANGE.max}
      step="0.01"
      aria-valuetext="{fmt(ratio, 2)} times the critical Rayleigh number"
      bind:value={ratio}
      oninput={onSlider}
    />
    <output for="{uid}-ratio" aria-live="off">{fmt(ratio, 2)}×</output>
  </div>

  <div class="row">
    {#if !reducedMotion}
      <button type="button" class="btn" onclick={togglePlay}>{playing ? "Pause" : "Play"}</button>
    {/if}
    <button type="button" class="btn" onclick={reset}>Reset</button>
    <p class="caption">
      {#if reducedMotion}
        {busy
          ? `Computing the steady state… ${busySeconds} s`
          : steady === false
            ? "Still settling: shown after the time limit."
            : "Steady state shown (reduced motion)."}
      {:else}
        Reset starts again from a fresh random disturbance.
      {/if}
    </p>
  </div>

  <div class="panels" class:beside bind:clientWidth={panelsW} bind:clientHeight={panelsH}>
    <div class="field-wrap" style:max-width={fieldMaxW ? `${fieldMaxW}px` : null}>
      <span class="plate">cold plate</span>
      <div class="field" bind:clientWidth={fieldW} bind:clientHeight={fieldH}>
        <canvas bind:this={canvas} role="img" aria-label={ariaLabel}></canvas>
      </div>
      <span class="plate">hot plate</span>
      <div class="legend" aria-hidden="true">
        <span>cold</span><i style:background={legendGradient}></i><span>hot</span>
      </div>
    </div>

    <div class="plot" bind:clientWidth={plotW} bind:clientHeight={plotH}>
      <svg viewBox="0 0 {pw} {ph}" width="100%" height="100%" role="img" aria-label={plotLabel}>
        <text class="title" x={M.l} y={13}>
          Heat flux (Nu) vs Ra / Ra<tspan baseline-shift="sub" font-size="75%">c</tspan>
        </text>
        {#each Y_TICKS as t (t)}
          <line class="grid" x1={M.l} x2={pw - M.r} y1={yOf(t)} y2={yOf(t)} />
          <text class="tick" x={M.l - 6} y={yOf(t)} text-anchor="end" dominant-baseline="central">
            {t.toFixed(1)}
          </text>
        {/each}
        {#each X_TICKS as t (t)}
          <text class="tick" x={xOf(t)} y={ph - M.b + 14} text-anchor="middle">{t}</text>
        {/each}
        <line class="axis" x1={M.l} x2={pw - M.r} y1={ph - M.b} y2={ph - M.b} />
        <line class="onset" x1={xOf(1)} x2={xOf(1)} y1={M.t} y2={ph - M.b} />
        <text class="tick" x={xOf(1) + 4} y={M.t + 9}>onset</text>
        <text class="tick" x={pw - M.r} y={ph - 4} text-anchor="end">
          Ra / Ra<tspan baseline-shift="sub" font-size="75%">c</tspan>
        </text>
        <path class="curve" d={curvePath} />
        <circle class="live" cx={xOf(liveRatio)} cy={yOf(nu)} r="4.5" />
        <!-- Legend in the empty lower-right corner (the curve is high there). -->
        <text class="note" x={pw - M.r - 4} y={ph - M.b - 22} text-anchor="end">
          {pw < 480
            ? "line: model, four rolls"
            : "line: steady states computed by this model, four rolls"}
        </text>
        <text class="note" x={pw - M.r - 4} y={ph - M.b - 8} text-anchor="end">
          dot: live simulation
        </text>
      </svg>
    </div>
  </div>

  <div class="readouts">
    <div>Regime<b>{regime}</b></div>
    <div>Heat flux, Nu<b>{fmt(nu, 2)}</b></div>
    <div>Onset<b>Ra<sub>c</sub>&nbsp;≈&nbsp;1708</b></div>
    <div>Entropy production ÷ its conduction value<b>{fmt(dissipation, 2)}</b></div>
  </div>
  <p class="caption">
    Colour: temperature (hot red, cold blue){reducedMotion ? "" : " · dots: fluid tracers"}. Regime
    is convection when Nu &gt; {NU_CONVECTING}. Entropy production from heat flow, divided by its
    value for conduction alone, equals Nu in a steady state, to within the grid's accuracy ({cite(
      SOURCES.thermalDissipation,
    )}); while the flow is changing the two can differ.
  </p>
  <p class="caption">
    Ra ({cite(SOURCES.rayleighNumber)}); Ra<sub>c</sub>&nbsp;≈&nbsp;{RA_C.toFixed(0)} for rigid plates
    ({cite(SOURCES.criticalRayleigh)}). The line follows four rolls; above about 3 Ra<sub>c</sub> a
    fresh start can settle into six narrower rolls, which carry less heat, so the live dot then sits
    below the line. Slider range is illustrative. {reducedMotion
      ? "One tiny random disturbance (at most 0.1% of ΔT, illustrative) is added before each steady-state search, so a state above onset has something to grow from."
      : "A tiny random disturbance (at most 0.05% of ΔT, illustrative) is added every tenth of a diffusion time, standing in for the small disturbances of a real fluid."}
  </p>
  <p class="visually-hidden" aria-live="polite">{spoken}</p>
</div>

<style>
  .cv {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-height: auto;
  }

  .slider {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
  }
  .slider label {
    white-space: nowrap;
  }
  .slider input {
    flex: 1;
    min-width: 0;
    accent-color: var(--ink);
  }
  .slider output {
    min-width: 56px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .row {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .btn {
    font: inherit;
    font-size: 12px;
    padding: 3px 10px;
    min-width: 58px;
    border: 1px solid var(--ink);
    border-radius: var(--radius-sm);
    background: var(--surface);
    color: var(--ink);
    cursor: pointer;
    flex: none;
  }
  .btn:hover {
    background: var(--eq-bg);
  }
  .caption {
    font-size: var(--text-xs);
    color: var(--muted);
    margin: 0;
  }

  .panels {
    flex: 1;
    /* Never shrink below field + plot minimum: on a very short window the panel scrolls
       (ChapterLayout .viz) instead of the plot sliding under the readouts. */
    min-height: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .panels.beside {
    flex-direction: row;
    align-items: center;
  }
  .field-wrap {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: none;
    width: 100%;
    align-self: center;
  }
  .beside .field-wrap {
    flex: 62 1 0;
  }
  .plate {
    font-size: var(--text-xs);
    color: var(--ink-soft);
    line-height: 1.2;
  }
  .field {
    position: relative;
    width: 100%;
    /* True aspect ratio of the box (4 : 1), so the rolls keep their real shape. */
    aspect-ratio: 4 / 1;
    border: 1px solid var(--rule);
    border-radius: var(--radius-sm);
    overflow: hidden;
    background: var(--surface);
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }
  .legend {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--text-xs);
    color: var(--ink-soft);
    margin-top: 3px;
  }
  .legend i {
    display: block;
    width: 90px;
    height: 8px;
    border-radius: 2px;
  }

  .plot {
    position: relative;
    flex: 1;
    min-height: 120px;
    background: var(--surface);
    border: 1px solid var(--rule);
    border-radius: var(--radius-sm);
  }
  .beside .plot {
    flex: 38 1 0;
    align-self: stretch;
  }
  svg {
    position: absolute;
    inset: 0;
    display: block;
    font-family: var(--font-sans);
  }
  .title {
    font-size: 11px;
    fill: var(--ink-soft);
  }
  .grid {
    stroke: var(--rule);
    stroke-width: 1;
  }
  .axis {
    stroke: var(--ink-soft);
    stroke-width: 1;
  }
  .onset {
    stroke: var(--ink-soft);
    stroke-width: 1;
    stroke-dasharray: 3 3;
  }
  .tick {
    font-size: 10px;
    fill: var(--ink-soft);
    font-variant-numeric: tabular-nums;
  }
  .note {
    font-size: 10px;
    fill: var(--ink-soft);
  }
  .curve {
    fill: none;
    stroke: var(--warm);
    stroke-width: 2;
  }
  .live {
    fill: var(--ink);
    stroke: #fff;
    stroke-width: 1.5;
  }

  .readouts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    font-size: 11px;
    color: var(--ink-soft);
  }
  .readouts b {
    display: block;
    font-size: 15px;
    color: var(--ink);
    font-family: var(--font-serif);
    font-weight: normal;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* Phones: larger touch targets. */
  @media (max-width: 799.98px) {
    .btn {
      min-height: 44px;
      padding: 8px 14px;
    }
    .slider {
      flex-wrap: wrap;
    }
    .slider label {
      flex-basis: 100%;
      white-space: normal;
    }
    .slider input {
      height: 44px;
    }
  }
</style>
