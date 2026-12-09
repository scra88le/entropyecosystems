<script lang="ts">
  // Ch 3 view: the replicator arena. Layout follows mockups/ch3.html (right panel).
  // The view imports the model; the model never imports the view.
  import { onMount } from "svelte";
  import {
    DEFAULT_PARAMS,
    DEFAULT_POPULATION,
    MAX_POWER,
    SOURCES,
    START_R_RANGE,
    createPopulation,
    generation,
    histogram,
    stats,
  } from "../models/replicators";
  import { mulberry32 } from "../models/random";
  import { getSource } from "../data";

  interface Props {
    /** initial starting uptake rate r, dimensionless (default 0.1, illustrative) */
    initialStartR?: number;
  }

  let { initialStartR = DEFAULT_POPULATION.startR }: Props = $props();

  const uid = $props.id();

  // svelte-ignore state_referenced_locally
  let startR = $state(initialStartR);
  let running = $state(false);
  let reducedMotion = $state(false);
  let visible = $state(true);
  let userActed = false;

  /** Generations per second of wall-clock time while running. */
  const GEN_RATE = 12;
  /** Longest wall-clock gap counted in one frame, s (a stalled tab does not jump ahead). */
  const MAX_FRAME_S = 0.05;
  /** Generations computed at once per click with reduced motion. */
  const STATIC_GENERATIONS = 50;
  /** Histogram bins over r ∈ [0, 1] (width 0.025). */
  const BINS = 40;
  /** The tallest bar reaches this share of the plot height, below the power peak's label. */
  const BAR_TOP = 0.7;

  // The population and its random stream are plain values, advanced outside Svelte's
  // reactivity; `shown` publishes a summary to the view after each batch of generations.
  let seed = DEFAULT_POPULATION.seed;
  let rand = mulberry32(seed);
  let pop = createPopulation({ ...DEFAULT_POPULATION, startR, rand });
  let gen = 0;

  function snapshot() {
    return { gen, seed, ...stats(pop), hist: histogram(pop, BINS) };
  }
  let shown = $state(snapshot());

  /** Every key is in sources.json (an unknown key fails the build via getSource). */
  const cite = (...keys: readonly string[]) => keys.map((k) => getSource(k).short).join("; ");

  function fmt(v: number, digits: number): string {
    return Number.isFinite(v) ? v.toFixed(digits) : "–";
  }
  const pct = (v: number) => `${fmt(Math.min(100, Math.max(0, v * 100)), 0)}%`;

  function publish() {
    shown = snapshot();
  }

  /** A fresh population from the current start, on the current seed. */
  function restart() {
    rand = mulberry32(seed);
    pop = createPopulation({ ...DEFAULT_POPULATION, startR, rand });
    gen = 0;
    publish();
  }

  function advanceGenerations(n: number) {
    for (let i = 0; i < n; i++) pop = generation(pop, rand, DEFAULT_PARAMS);
    gen += n;
  }

  let pending = 0;
  function advance(seconds: number) {
    pending += Math.min(seconds, MAX_FRAME_S) * GEN_RATE;
    const n = Math.floor(pending);
    if (n < 1) return;
    pending -= n;
    advanceGenerations(n);
    publish();
  }

  // ---- Animation loop ---------------------------------------------------------------------
  let raf = 0;
  let last = 0;
  function frame(t: number) {
    raf = 0;
    if (reducedMotion || !running || !visible) return;
    if (last) advance((t - last) / 1000);
    last = t;
    raf = requestAnimationFrame(frame);
  }
  $effect(() => {
    if (!reducedMotion && running && visible) {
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
    const onMotion = () => {
      reducedMotion = mq.matches;
      if (reducedMotion) running = false;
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
    userActed = true;
    startR = e.currentTarget.valueAsNumber;
    restart();
  }

  function onRun() {
    userActed = true;
    if (reducedMotion) {
      advanceGenerations(STATIC_GENERATIONS);
      publish();
    } else {
      running = !running;
    }
  }

  function reset() {
    userActed = true;
    seed += 1;
    restart();
  }

  // ---- Chart geometry ---------------------------------------------------------------------
  let width = $state(0);
  let height = $state(0);
  const w = $derived(width > 0 ? width : 560);
  const h = $derived(height > 0 ? height : 240);
  const narrow = $derived(w < 440 || h < 220);
  const M = $derived({ l: narrow ? 38 : 44, r: 14, t: 6, b: 34 });
  /** Band above the plot: power label in the top row, the mean's label in the second, px. */
  const BAND = 30;
  const yTop = $derived(M.t + BAND);
  const plotB = $derived(h - M.b);
  const plotR = $derived(w - M.r);
  const xOf = (r: number) => M.l + (plotR - M.l) * r;
  const yOf = (v: number) => plotB - (plotB - yTop) * Math.min(Math.max(v, 0), 1);

  const SAMPLES = 101;
  const powerPath = $derived(
    Array.from({ length: SAMPLES }, (_, i) => {
      const r = i / (SAMPLES - 1);
      return `${i ? "L" : "M"}${xOf(r).toFixed(1)},${yOf((r * (1 - r)) / MAX_POWER).toFixed(1)}`;
    }).join(""),
  );

  const bars = $derived.by(() => {
    const top = Math.max(1, ...shown.hist);
    const bw = (plotR - M.l) / BINS;
    return shown.hist.map((c, i) => {
      const y = yOf((BAR_TOP * c) / top);
      return { i, x: M.l + i * bw + 0.5, w: Math.max(1, bw - 1), y, h: plotB - y };
    });
  });

  const X_TICKS = [0, 0.25, 0.5, 0.75, 1];
  const Y_TICKS = [0, 0.5, 1];

  // Efficiency label runs along its line, near the top left, where no bar ever reaches.
  const ETA_LABEL_R = 0.05;
  const etaAngle = $derived((Math.atan2(plotB - yTop, plotR - M.l) * 180) / Math.PI);

  // Mean marker: label in the band above the plot, kept inside the chart.
  const meanX = $derived(xOf(shown.meanR));
  const meanText = $derived(`${narrow ? "mean" : "population mean"} r = ${fmt(shown.meanR, 2)}`);
  const meanAnchor = $derived(
    shown.meanR < 0.2 ? "start" : shown.meanR > 0.8 ? "end" : ("middle" as const),
  );
  const meanLabelX = $derived(
    meanAnchor === "start"
      ? Math.max(M.l, meanX - 6)
      : meanAnchor === "end"
        ? Math.min(plotR, meanX + 6)
        : meanX,
  );

  // "population" sits beside the histogram, on whichever side has room, at mid-bar height.
  const POP_LABEL_W = 62;
  const popLabel = $derived.by(() => {
    const occupied = bars.filter((b) => b.h > 0);
    const left = occupied.length ? occupied[0].x : meanX;
    const right = occupied.length ? occupied[occupied.length - 1].x + occupied[0].w : meanX;
    const toR = (x: number) => (x - M.l) / (plotR - M.l);
    const place =
      right + 6 + POP_LABEL_W <= plotR
        ? { x: right + 6, anchor: "start" as const, mid: right + 6 + POP_LABEL_W / 2 }
        : {
            x: Math.max(M.l + POP_LABEL_W, left - 6),
            anchor: "end" as const,
            mid: Math.max(M.l + POP_LABEL_W, left - 6) - POP_LABEL_W / 2,
          };
    // Keep clear of the dashed efficiency line (height 1 − r) where the label sits.
    const level = Math.abs(BAR_TOP * 0.45 - (1 - toR(place.mid))) < 0.08 ? 0.2 : 0.45;
    return { x: place.x, y: yOf(BAR_TOP * level), anchor: place.anchor };
  });

  // ---- Text alternatives ------------------------------------------------------------------
  const liveLabel = $derived(
    `Histogram of the population's uptake rates r at generation ${shown.gen}, with the power ` +
      `curve P = r(1 − r), which peaks at r = 0.5, and the efficiency line η = 1 − r. ` +
      `Population mean r = ${fmt(shown.meanR, 2)}; mean efficiency ${pct(shown.meanEta)}; ` +
      `mean power ${pct(shown.powerShare)} of the maximum.`,
  );
  // The chart's label follows the run but is not rewritten every generation: it updates once
  // the values have held still for a moment (paused, or after a reduced-motion batch).
  // svelte-ignore state_referenced_locally
  let ariaLabel = $state(liveLabel);
  $effect(() => {
    const text = liveLabel;
    const id = setTimeout(() => (ariaLabel = text), 1000);
    return () => clearTimeout(id);
  });

  // Screen readers: announce once the state has held still for 1.5 s, and only after the
  // reader has interacted. Visible readouts are not live regions.
  const summary = $derived(
    `Generation ${shown.gen}. Mean uptake rate ${fmt(shown.meanR, 2)}. Mean efficiency ` +
      `${pct(shown.meanEta)}. Power ${pct(shown.powerShare)} of the maximum.`,
  );
  let spoken = $state("");
  $effect(() => {
    const text = summary;
    if (!userActed) return;
    const id = setTimeout(() => (spoken = text), 1500);
    return () => clearTimeout(id);
  });

  const runLabel = $derived(
    reducedMotion ? `Run ${STATIC_GENERATIONS} generations` : running ? "Pause" : "Run selection",
  );
</script>

<div
  class="rep"
  data-generation={shown.gen}
  data-mean-r={fmt(shown.meanR, 6)}
  data-power-share={fmt(shown.powerShare, 6)}
  data-seed={shown.seed}
>
  <div class="slider">
    <label for="{uid}-r">Starting uptake rate, r</label>
    <input
      id="{uid}-r"
      type="range"
      min={START_R_RANGE.min}
      max={START_R_RANGE.max}
      step="0.01"
      aria-valuetext={fmt(startR, 2)}
      bind:value={startR}
      oninput={onSlider}
    />
    <output for="{uid}-r" aria-live="off">{fmt(startR, 2)}</output>
  </div>

  <div class="row">
    <button type="button" class="btn" class:on={running} onclick={onRun}>
      {runLabel}
    </button>
    <button type="button" class="btn" onclick={reset}>Reset</button>
    {#if reducedMotion}
      <p class="caption">
        Reduced motion: each click computes {STATIC_GENERATIONS} generations at once.
      </p>
    {/if}
  </div>

  <div class="chart" bind:this={chartEl} bind:clientWidth={width} bind:clientHeight={height}>
    <svg viewBox="0 0 {w} {h}" width="100%" height="100%" role="img" aria-label={ariaLabel}>
      {#each Y_TICKS as t (t)}
        <line class="grid" x1={M.l} x2={plotR} y1={yOf(t)} y2={yOf(t)} />
        <text class="tick" x={M.l - 6} y={yOf(t)} text-anchor="end" dominant-baseline="central">
          {t}
        </text>
      {/each}

      {#each bars as b (b.i)}
        {#if b.h > 0}
          <rect class="bar" x={b.x} y={b.y} width={b.w} height={b.h} />
        {/if}
      {/each}

      {#each X_TICKS as t (t)}
        <text class="tick" x={xOf(t)} y={plotB + 13} text-anchor="middle">{t}</text>
      {/each}
      <line class="axis" x1={M.l} x2={plotR} y1={plotB} y2={plotB} />
      <text class="tick" x={plotR} y={h - 5} text-anchor="end">uptake rate, r →</text>
      <text
        class="tick"
        transform="translate(11 {(yTop + plotB) / 2}) rotate(-90)"
        text-anchor="middle"
      >
        {narrow ? "share of maximum" : "lines: share of each maximum"}
      </text>

      <!-- White casings keep the lines legible where they cross the bars. -->
      <line class="casing casing-eta" x1={xOf(0)} y1={yOf(1)} x2={xOf(1)} y2={yOf(0)} />
      <path class="casing casing-power" d={powerPath} />
      <line class="line eta" x1={xOf(0)} y1={yOf(1)} x2={xOf(1)} y2={yOf(0)} />
      <path class="line power" d={powerPath} />

      <!-- Mean marker, drawn under the labels so their halos keep them legible. -->
      <line class="mean" x1={meanX} x2={meanX} y1={yTop - 2} y2={plotB} />
      <path
        class="mean-tick"
        d="M{meanX - 4},{plotB + 1}L{meanX + 4},{plotB + 1}L{meanX},{plotB - 5}Z"
      />

      <!-- Direct labels: efficiency along its line, power under its peak, population beside the bars. -->
      <text
        class="lab eta-lab"
        transform="translate({xOf(ETA_LABEL_R) + 4} {yOf(1 - ETA_LABEL_R) - 5}) rotate({etaAngle})"
      >
        {narrow ? "efficiency η" : "efficiency η = 1 − r"}
      </text>
      <text class="lab power-lab" x={xOf(0.5)} y={M.t + 11} text-anchor="middle">
        {narrow ? "power P" : "useful power P = r(1 − r)"}
      </text>
      <text class="lab pop-lab" x={popLabel.x} y={popLabel.y} text-anchor={popLabel.anchor}>
        population
      </text>

      <text class="lab mean-lab" x={meanLabelX} y={yTop - 5} text-anchor={meanAnchor}>
        {meanText}
      </text>
    </svg>
  </div>

  <div class="readouts">
    <div>Generation<b>{shown.gen}</b></div>
    <div>Mean r<b>{fmt(shown.meanR, 2)}</b></div>
    <div>Mean efficiency η<b>{pct(shown.meanEta)}</b></div>
    <div>Mean power ÷ maximum<b>{pct(shown.powerShare)}</b></div>
  </div>
  <p class="caption">
    Bars: how many of the {DEFAULT_POPULATION.n} replicators have each uptake rate, scaled to the tallest
    bar. Solid line: useful power P = r(1 − r); dashed: efficiency η = 1 − r; both as a share of their
    maximum. Vertical line: the population mean.
  </p>
  <p class="caption">
    The trade-off η = 1 − r and fitness ∝ power are assumptions of this illustrative model, as are
    the baseline fitness ({DEFAULT_PARAMS.baseline}) and mutation size (±{DEFAULT_PARAMS.mutation}).
    Maximum energy flux: {cite(SOURCES.lotka)}; speed–efficiency trade-off (Odum &amp; Pinkerton)
    reviewed in {cite(SOURCES.review)}.
  </p>
  <p class="visually-hidden" aria-live="polite">{spoken}</p>
</div>

<style>
  .rep {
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
  .btn.on {
    background: var(--ink);
    color: #fff;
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
  .bar {
    /* Darker than the mock-up's #9db4d8 (2.1:1) to reach 3.2:1 on white. */
    fill: #7590c4;
  }
  .casing {
    fill: none;
    stroke: var(--surface);
    stroke-width: 4;
    stroke-linejoin: round;
  }
  .casing-power {
    stroke-width: 5.5;
  }
  /* Dashed like the line it sits under (period 9), 1 px wider at each end of a dash,
     so the gaps still show the bar and the dash pattern stays a visible cue. */
  .casing-eta {
    stroke-dasharray: 7 2;
    stroke-dashoffset: 1;
  }
  .line {
    fill: none;
    stroke-linejoin: round;
  }
  .power {
    stroke: var(--warm);
    stroke-width: 2.75;
  }
  .eta {
    stroke: var(--life);
    stroke-width: 1.75;
    stroke-dasharray: 5 4;
  }
  .mean {
    stroke: var(--ink);
    stroke-width: 1.25;
  }
  .mean-tick {
    fill: var(--ink);
  }
  .lab {
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    /* Halo so a label stays legible where it meets a line or a bar. */
    paint-order: stroke;
    stroke: var(--surface);
    stroke-width: 3px;
    stroke-linejoin: round;
  }
  .eta-lab {
    fill: var(--life);
  }
  .power-lab {
    fill: var(--warm);
  }
  .pop-lab {
    fill: var(--cool);
  }
  .mean-lab {
    fill: var(--ink);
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
