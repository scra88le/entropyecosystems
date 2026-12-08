<script lang="ts">
  // Ch 4 view: the Morowitz cycling box model. Layout follows mockups/ch4.html (right panel).
  // The view imports the model; the model never imports the view.
  import { onMount } from "svelte";
  import {
    DEFAULT_DT,
    DEFAULT_PARAMS,
    DEFAULT_STATE,
    D_RANGE,
    SOURCES,
    type CyclingState,
    simulate,
    steadyState,
    step,
    throughput,
  } from "../models/cycling";
  import { getSource } from "../data";

  interface Props {
    /** initial decomposition rate d, per unit model time (default 0.3, illustrative) */
    initialDecomposition?: number;
  }

  let { initialDecomposition = DEFAULT_PARAMS.d }: Props = $props();

  const uid = $props.id();

  // svelte-ignore state_referenced_locally
  let d = $state(initialDecomposition);
  let playing = $state(true);
  let reducedMotion = $state(false);
  let visible = $state(true);
  let userActed = false;

  /** RK4 steps per trace sample. */
  const STEPS_PER_FRAME = 2;
  /** Model time between trace samples. */
  const SAMPLE_DT = STEPS_PER_FRAME * DEFAULT_DT;
  /** Model time per second of wall-clock time (one sample per 60 Hz frame): the default run
   * settles in about 3 s whatever the screen's refresh rate. */
  const MODEL_RATE = SAMPLE_DT * 60;
  /** Longest wall-clock gap counted in one frame, s (a stalled tab does not jump ahead). */
  const MAX_FRAME_S = 0.05;
  /** The run counts as settled, and the loop idles, when no stock moves more than this per sample. */
  const SETTLED = 1e-9;
  /** Model time shown in the trace window. */
  const WINDOW = 30;
  const MAX_POINTS = Math.round(WINDOW / SAMPLE_DT) + 1;

  const params = $derived({ ...DEFAULT_PARAMS, d });

  // The model's stocks and trace are plain values, advanced outside Svelte's reactivity;
  // `shown` and `traceVersion` publish them to the view once per frame.
  let stocks: CyclingState = { ...DEFAULT_STATE };
  let trace: number[] = [];
  let shown = $state<CyclingState>({ ...DEFAULT_STATE });
  let traceVersion = $state(0);
  /** True once the run has stopped changing; any input wakes it. */
  let settled = $state(false);

  const uptake = $derived(throughput(shown, params));
  const steadyUptake = $derived(throughput(steadyState(params), params));

  /** Every key is in sources.json (an unknown key fails the build via getSource). */
  const cite = (...keys: readonly string[]) => keys.map((k) => getSource(k).short).join("; ");

  function fmt(v: number, digits: number): string {
    return Number.isFinite(v) ? v.toFixed(digits) : "–";
  }
  const pct = (v: number) => `${fmt(Math.min(100, Math.max(0, v * 100)), 0)}%`;

  function publish() {
    shown = { ...stocks };
    traceVersion += 1;
  }

  /** Advance one trace sample; returns the largest change in any stock. */
  function sample(): number {
    const p = { ...DEFAULT_PARAMS, d };
    const before = stocks;
    for (let k = 0; k < STEPS_PER_FRAME; k++) stocks = step(stocks, p, DEFAULT_DT);
    trace.push(throughput(stocks, p));
    if (trace.length > MAX_POINTS) trace.splice(0, trace.length - MAX_POINTS);
    return Math.max(
      Math.abs(stocks.N - before.N),
      Math.abs(stocks.B - before.B),
      Math.abs(stocks.D - before.D),
    );
  }

  let pending = 0;
  function advance(seconds: number) {
    pending += Math.min(seconds, MAX_FRAME_S) * MODEL_RATE;
    let change = Infinity;
    while (pending >= SAMPLE_DT) {
      change = sample();
      pending -= SAMPLE_DT;
    }
    if (change < SETTLED) settled = true;
    publish();
  }

  /** Any input restarts a paused or settled run, so the readouts follow the controls. */
  function wake() {
    userActed = true;
    settled = false;
    playing = true;
  }

  /**
   * Reduced motion: run the model to the end of the window at once, draw that run, and show
   * the steady state reached from the current stocks. With d = 0 the state shown is the end
   * of the run (biomass all but gone, uptake below a thousandth of its start), not the exact
   * limit, so that a little biomass remains to regrow if decomposition is restored, as it
   * would in the animated run.
   */
  function runStatic() {
    const p = { ...DEFAULT_PARAMS, d };
    const run = simulate(
      stocks,
      p,
      DEFAULT_DT,
      (MAX_POINTS - 1) * STEPS_PER_FRAME,
      STEPS_PER_FRAME,
    );
    trace = run.map((s) => throughput(s, p));
    stocks = d > 0 ? steadyState(p, stocks) : run[run.length - 1];
    publish();
  }

  // ---- Animation loop ---------------------------------------------------------------------
  let raf = 0;
  let last = 0;
  function frame(t: number) {
    raf = 0;
    if (reducedMotion || !playing || !visible || settled) return;
    if (last) advance((t - last) / 1000);
    last = t;
    raf = requestAnimationFrame(frame);
  }
  $effect(() => {
    if (!reducedMotion && playing && visible && !settled) {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  });

  let chartEl: HTMLDivElement | undefined = $state();

  onMount(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion = mq.matches;
    if (reducedMotion) runStatic();
    const onMotion = () => {
      reducedMotion = mq.matches;
      if (reducedMotion) runStatic();
    };
    mq.addEventListener("change", onMotion);

    // Do not burn CPU while the model is off screen or the tab is hidden.
    let onScreen = true;
    const update = () => (visible = onScreen && document.visibilityState === "visible");
    const io = new IntersectionObserver((entries) => {
      onScreen = entries.some((en) => en.isIntersecting);
      update();
    });
    if (chartEl) io.observe(chartEl);
    document.addEventListener("visibilitychange", update);

    return () => {
      mq.removeEventListener("change", onMotion);
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };
  });

  // ---- Controls ---------------------------------------------------------------------------
  function onSlider(e: Event & { currentTarget: HTMLInputElement }) {
    wake();
    d = e.currentTarget.valueAsNumber;
    if (reducedMotion) runStatic();
  }

  function removeDecomposers() {
    wake();
    d = 0;
    if (reducedMotion) runStatic();
  }

  function reset() {
    wake();
    d = DEFAULT_PARAMS.d;
    stocks = { ...DEFAULT_STATE };
    trace = [throughput(stocks, DEFAULT_PARAMS)];
    if (reducedMotion) runStatic();
    else publish();
  }

  function togglePlay() {
    userActed = true;
    playing = !playing;
    settled = false;
  }

  // ---- Chart geometry ---------------------------------------------------------------------
  let width = $state(0);
  let height = $state(0);
  const w = $derived(width > 0 ? width : 560);
  const h = $derived(height > 0 ? height : 240);
  const narrow = $derived(w < 440);
  /** Width reserved on the right for the stacked bar and its labels, px. */
  const barCol = $derived(narrow ? 126 : 138);
  const M = { l: 38, t: 22, b: 30 };
  const plotR = $derived(w - barCol - 14);
  const plotB = $derived(h - M.b);

  const yMax = $derived.by(() => {
    void traceVersion;
    let top = Math.max(steadyUptake, 0.1);
    for (const v of trace) if (v > top) top = v;
    return Math.ceil(top * 10 - 1e-9) / 10;
  });
  const yTicks = $derived.by(() => {
    const n = Math.round(yMax * 10);
    const stride = n > 4 ? 2 : 1;
    const out: number[] = [];
    for (let i = 0; i <= n; i += stride) out.push(i / 10);
    return out;
  });
  const xOf = (i: number) => M.l + ((plotR - M.l) * i) / (MAX_POINTS - 1);
  const yOf = (v: number) => plotB - ((plotB - M.t) * Math.min(Math.max(v, 0), yMax)) / yMax;

  const tracePath = $derived.by(() => {
    void traceVersion;
    let s = "";
    for (let i = 0; i < trace.length; i++) {
      s += `${i ? "L" : "M"}${xOf(i).toFixed(1)},${yOf(trace[i]).toFixed(1)}`;
    }
    return s;
  });
  const steadyY = $derived(yOf(steadyUptake));
  const steadyText = $derived(
    narrow
      ? `steady state: ${d > 0 ? fmt(steadyUptake, 3) : "zero"}`
      : d > 0
        ? `steady state for this d: ${fmt(steadyUptake, 3)}`
        : "steady state with no decomposers: zero",
  );
  const steadyLabelY = $derived(steadyY - M.t < 16 ? steadyY + 12 : steadyY - 5);

  // Stacked bar: nutrients on top, biomass, detritus at the bottom.
  const barX = $derived(w - barCol + 6);
  const BAR_W = 22;
  const barTop = M.t;
  const barBottom = $derived(plotB);
  const segments = $derived.by(() => {
    const H = barBottom - barTop;
    const parts = [
      { key: "N", name: "Nutrients", v: shown.N, cls: "seg-n" },
      { key: "B", name: "Biomass", v: shown.B, cls: "seg-b" },
      { key: "D", name: "Detritus", v: shown.D, cls: "seg-d" },
    ];
    const sum = parts.reduce((a, p) => a + Math.max(0, p.v), 0) || 1;
    let y = barTop;
    const segs = parts.map((p) => {
      const hh = (H * Math.max(0, p.v)) / sum;
      const seg = { ...p, y, h: hh, mid: y + hh / 2, labelY: y + hh / 2 };
      y += hh;
      return seg;
    });
    // Keep labels at least 14 px apart and inside the bar's span, so tiny segments stay legible.
    const GAP = 14;
    segs[0].labelY = Math.max(segs[0].labelY, barTop + 4);
    for (let i = 1; i < segs.length; i++) {
      segs[i].labelY = Math.max(segs[i].labelY, segs[i - 1].labelY + GAP);
    }
    segs[segs.length - 1].labelY = Math.min(segs[segs.length - 1].labelY, barBottom - 4);
    for (let i = segs.length - 2; i >= 0; i--) {
      segs[i].labelY = Math.min(segs[i].labelY, segs[i + 1].labelY - GAP);
    }
    return segs;
  });

  // ---- Text alternatives ------------------------------------------------------------------
  const liveLabel = $derived(
    `Line chart of throughput (uptake) over the last ${WINDOW} model time units: now ` +
      `${fmt(uptake, 3)}; steady state for this decomposition rate ${fmt(steadyUptake, 3)}. ` +
      `Stacked bar of the nutrient stock: nutrients ${pct(shown.N)}, biomass ${pct(shown.B)}, ` +
      `detritus ${pct(shown.D)}.`,
  );
  // The chart's label follows the run but is not rewritten every frame: it updates once the
  // values have held still for a moment (and at once when the run is settled or static).
  // svelte-ignore state_referenced_locally
  let ariaLabel = $state(liveLabel);
  $effect(() => {
    const text = liveLabel;
    const id = setTimeout(() => (ariaLabel = text), 1000);
    return () => clearTimeout(id);
  });

  // Screen readers: announce once the state has settled (text unchanged for 1.5 s), and only
  // after the reader has interacted. Visible readouts are not live regions.
  const summary = $derived(
    `Decomposition rate ${fmt(d, 2)}. Throughput ${fmt(uptake, 3)}. Nutrients ` +
      `${pct(shown.N)}, biomass ${pct(shown.B)}, detritus ${pct(shown.D)}.`,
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
  class="cy"
  data-throughput={fmt(uptake, 6)}
  data-n={fmt(shown.N, 6)}
  data-b={fmt(shown.B, 6)}
  data-d={fmt(shown.D, 6)}
>
  <div class="slider">
    <label for="{uid}-d">Decomposition rate, d (illustrative)</label>
    <input
      id="{uid}-d"
      type="range"
      min={D_RANGE.min}
      max={D_RANGE.max}
      step="0.01"
      aria-valuetext="{fmt(d, 2)} per unit time"
      bind:value={d}
      oninput={onSlider}
    />
    <output for="{uid}-d" aria-live="off">{fmt(d, 2)}</output>
  </div>

  <div class="row">
    <button type="button" class="btn" onclick={removeDecomposers}> Remove decomposers </button>
    <button type="button" class="btn" onclick={reset}>Reset</button>
    {#if !reducedMotion}
      <button type="button" class="btn" onclick={togglePlay}>{playing ? "Pause" : "Play"}</button>
    {:else}
      <p class="caption">Reduced motion: each change jumps to where the run settles.</p>
    {/if}
  </div>

  <div class="chart" bind:this={chartEl} bind:clientWidth={width} bind:clientHeight={height}>
    <svg viewBox="0 0 {w} {h}" width="100%" height="100%" role="img" aria-label={ariaLabel}>
      <text class="title" x={M.l} y={13}>
        {narrow ? "Throughput" : "Throughput (uptake) over time"}
      </text>
      {#each yTicks as t (t)}
        <line class="grid" x1={M.l} x2={plotR} y1={yOf(t)} y2={yOf(t)} />
        <text class="tick" x={M.l - 6} y={yOf(t)} text-anchor="end" dominant-baseline="central">
          {t.toFixed(1)}
        </text>
      {/each}
      <line class="axis" x1={M.l} x2={plotR} y1={plotB} y2={plotB} />
      <text class="tick" x={plotR} y={h - 8} text-anchor="end">
        {narrow ? "time →" : `time → (window: ${WINDOW} model time units)`}
      </text>

      <line class="steady" x1={M.l} x2={plotR} y1={steadyY} y2={steadyY} />
      <text class="note" x={plotR - 2} y={steadyLabelY} text-anchor="end">{steadyText}</text>
      <path class="trace" d={tracePath} />

      <text class="title" x={barX} y={13}>{narrow ? "Stock" : "Nutrient stock"}</text>
      {#each segments as s (s.key)}
        <rect class={s.cls} x={barX} y={s.y} width={BAR_W} height={Math.max(0, s.h)} />
      {/each}
      <rect class="bar-outline" x={barX} y={barTop} width={BAR_W} height={barBottom - barTop} />
      {#each segments as s (s.key)}
        {#if Math.abs(s.labelY - s.mid) > 2}
          <polyline
            class="leader"
            points="{barX + BAR_W + 1},{s.mid} {barX + BAR_W + 5},{s.mid} {barX +
              BAR_W +
              9},{s.labelY}"
          />
        {/if}
        <text class="seg-label" x={barX + BAR_W + 11} y={s.labelY} dominant-baseline="central">
          {s.name}
          {pct(s.v)}
        </text>
      {/each}
    </svg>
  </div>

  <div class="readouts">
    <div>Throughput (uptake)<b>{fmt(uptake, 3)}</b></div>
    <div>Nutrients<b>{pct(shown.N)}</b></div>
    <div>Biomass<b>{pct(shown.B)}</b></div>
    <div>Detritus<b>{pct(shown.D)}</b></div>
  </div>
  <p class="caption">
    Bar: where the fixed stock of nutrient sits: free nutrients (light green), biomass (dark green),
    detritus (brown). Line: throughput, the uptake flux u·N·B, taken in this model as proportional
    to the energy captured (arbitrary units); dashed: its steady state for the current d.
  </p>
  <p class="caption">
    All rates are illustrative, in arbitrary model units (uptake u = 3, mortality m = 0.3); the
    slider range is illustrative too. Cycling theorem: {cite(...SOURCES.cyclingTheorem)}. Earth as a
    closed system: {cite(SOURCES.review)} §4.1.
  </p>
  <p class="visually-hidden" aria-live="polite">{spoken}</p>
</div>

<style>
  .cy {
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
    min-width: 40px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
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

  .chart {
    position: relative;
    flex: 1;
    min-height: 170px;
    background: var(--surface);
    border: 1px solid var(--rule);
    border-radius: var(--radius-sm);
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
  .tick {
    font-size: 10px;
    fill: var(--ink-soft);
    font-variant-numeric: tabular-nums;
  }
  .note {
    font-size: 10px;
    fill: var(--ink-soft);
    font-variant-numeric: tabular-nums;
  }
  .steady {
    stroke: var(--ink-soft);
    stroke-width: 1;
    stroke-dasharray: 4 3;
  }
  .trace {
    fill: none;
    stroke: var(--warm);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .seg-n {
    fill: var(--life-light);
  }
  .seg-b {
    fill: var(--life);
  }
  .seg-d {
    fill: var(--detritus);
  }
  /* White joins between segments; the outline gives the pale segment a 3:1 edge. */
  .seg-n,
  .seg-b,
  .seg-d {
    stroke: #fff;
    stroke-width: 1;
  }
  .bar-outline {
    fill: none;
    stroke: var(--ink-soft);
    stroke-width: 1;
  }
  .leader {
    fill: none;
    stroke: var(--ink-soft);
    stroke-width: 1;
  }
  .seg-label {
    font-size: 11px;
    fill: var(--ink);
    font-variant-numeric: tabular-nums;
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
    .chart {
      min-height: 220px;
    }
  }
</style>
