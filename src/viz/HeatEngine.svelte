<script lang="ts">
  // Ch 6 view: a two-box heat engine at maximum power. Layout follows mockups/ch6.html
  // (right panel). Static: every value is a closed-form function of the slider.
  // The view imports the model; the model never imports the view.
  import {
    DEFAULT_FLUX,
    DEFAULT_PARAMS,
    SOURCES,
    carnotMax,
    engine,
    fluxRange,
    maxPower,
  } from "../models/heatEngine";
  import { getSource } from "../data";

  interface Props {
    /** initial heat flux J, W m⁻² (default 0.2 R = 48 W m⁻², illustrative) */
    initialFlux?: number;
  }

  let { initialFlux = DEFAULT_FLUX }: Props = $props();

  const uid = $props.id();

  // svelte-ignore state_referenced_locally
  let J = $state(initialFlux);

  const P = DEFAULT_PARAMS;
  const RANGE = fluxRange(P);
  const best = maxPower(P);
  const etaMax = carnotMax(P);
  const now = $derived(engine(Math.min(RANGE.max, Math.max(RANGE.min, J)), P));

  const cite = (...keys: readonly string[]) =>
    keys
      .map((k) => getSource(k).short)
      .filter(Boolean)
      .join("; ");

  function fmt(v: number, digits: number): string {
    return Number.isFinite(v) ? v.toFixed(digits) : "–";
  }

  // ---- Curves, each scaled to its own maximum ----------------------------------------------
  const SAMPLES = 121;
  const xs = Array.from({ length: SAMPLES }, (_, i) => i / (SAMPLES - 1));
  const states = xs.map((x) => engine(x * P.R, P));
  const fluxShare = (x: number) => x;
  const etaShare = (x: number) => engine(x * P.R, P).eta / etaMax;
  const powerShare = (x: number) => engine(x * P.R, P).power / best.power;

  // ---- Geometry ------------------------------------------------------------------------------
  let width = $state(0);
  let height = $state(0);
  const w = $derived(width > 0 ? width : 560);
  const h = $derived(height > 0 ? height : 260);
  const narrow = $derived(w < 440);
  const tiny = $derived(w < 360);
  const M = { l: 44, r: 14, t: 20, b: 34 };
  /** Band above the curves for the direct labels, px. */
  const BAND = 16;
  const yTop = M.t + BAND;
  const plotB = $derived(h - M.b);
  const plotR = $derived(w - M.r);
  const xOf = (x: number) => M.l + (plotR - M.l) * x;
  const yOf = (v: number) => plotB - (plotB - yTop) * Math.min(Math.max(v, 0), 1);

  function path(f: (i: number) => number): string {
    return xs
      .map((x, i) => `${i ? "L" : "M"}${xOf(x).toFixed(1)},${yOf(f(i)).toFixed(1)}`)
      .join("");
  }
  const fluxPath = $derived(path((i) => fluxShare(xs[i])));
  const etaPath = $derived(path((i) => states[i].eta / etaMax));
  const powerPath = $derived(path((i) => states[i].power / best.power));

  // Heat-flux label runs along its straight line, near the top right where no other line is.
  const J_LABEL_X = 0.84;
  const fluxAngle = $derived((Math.atan2(-(plotB - yTop), plotR - M.l) * 180) / Math.PI);

  const X_TICKS = [0, 0.25, 0.5, 0.75, 1];
  const Y_TICKS = [0, 0.5, 1];

  const optShare = best.x;
  const optLabel = $derived(
    tiny
      ? `P: max at ${fmt(optShare, 2)} R`
      : narrow
        ? `power P: max at ${fmt(optShare, 2)} R`
        : `power P = J × η: maximum at J ≈ ${fmt(optShare, 2)} R`,
  );

  // ---- Text alternatives ---------------------------------------------------------------------
  const ariaLabel = $derived(
    `Line chart against heat flux as a share of R, each line scaled to its own maximum: heat ` +
      `flux rises in a straight line; Carnot efficiency falls from ${fmt(etaMax * 100, 1)} ` +
      `percent to zero; power, their product, peaks at J about ${fmt(optShare, 2)} R. Cursor at ` +
      `J = ${fmt(now.x, 2)} R: power ${fmt(now.power, 1)} watts per square metre, ` +
      `${fmt((now.power / best.power) * 100, 0)} percent of its maximum.`,
  );

  // Screen readers: one summary, 400 ms after the last change, and not on load.
  const summary = $derived(
    `Heat flux ${fmt(now.J, 0)} watts per square metre, ${fmt(now.x, 2)} R. Power ` +
      `${fmt(now.power, 1)} watts per square metre; Carnot efficiency ` +
      `${fmt(now.eta * 100, 1)} percent; entropy production ` +
      `${fmt(now.entropyProduction * 1000, 1)} milliwatts per square metre per kelvin; ` +
      `temperature difference remaining ${fmt(now.deltaT, 1)} kelvin.`,
  );
  let spoken = $state("");
  let firstRun = true;
  $effect(() => {
    const text = summary;
    if (firstRun) {
      firstRun = false;
      return;
    }
    const id = setTimeout(() => (spoken = text), 400);
    return () => clearTimeout(id);
  });
</script>

<div class="he" data-power={fmt(now.power, 4)} data-x={fmt(now.x, 4)}>
  <div class="slider">
    <label for="{uid}-j">Heat flux, J</label>
    <input
      id="{uid}-j"
      type="range"
      min={RANGE.min}
      max={RANGE.max}
      step="1"
      aria-valuetext="{fmt(now.J, 0)} watts per square metre, {fmt(now.x, 2)} R"
      bind:value={J}
    />
    <output for="{uid}-j" aria-live="off">{fmt(now.J, 0)} W m⁻² ({fmt(now.x, 2)} R)</output>
  </div>

  <div class="chart" bind:clientWidth={width} bind:clientHeight={height}>
    <svg viewBox="0 0 {w} {h}" width="100%" height="100%" role="img" aria-label={ariaLabel}>
      <text class="title" x={M.l} y={13}>Heat flux × efficiency = power</text>

      {#each Y_TICKS as t (t)}
        <line class="grid" x1={M.l} x2={plotR} y1={yOf(t)} y2={yOf(t)} />
        <text class="tick" x={M.l - 6} y={yOf(t)} text-anchor="end" dominant-baseline="central">
          {t}
        </text>
      {/each}
      {#each X_TICKS as t (t)}
        <text class="tick" x={xOf(t)} y={plotB + 13} text-anchor="middle">{t}</text>
      {/each}
      <line class="axis" x1={M.l} x2={plotR} y1={plotB} y2={plotB} />
      <text class="tick" x={plotR} y={h - 5} text-anchor="end">
        heat flux as a share of R, J / R →
      </text>
      <text
        class="tick"
        transform="translate(12 {(yTop + plotB) / 2}) rotate(-90)"
        text-anchor="middle"
      >
        {narrow ? "share of maximum" : "share of each line's maximum"}
      </text>

      <path class="line flux" d={fluxPath} />
      <path class="line eta" d={etaPath} />
      <path class="line power" d={powerPath} />

      <!-- Direct labels: efficiency at its start, power at its peak, heat flux along its line. -->
      <text class="lab eta-lab" x={M.l + 4} y={yTop - 5}>{tiny ? "η" : "efficiency η"}</text>
      <text
        class="lab flux-lab"
        transform="translate({xOf(J_LABEL_X)} {yOf(fluxShare(J_LABEL_X)) - 5}) rotate({fluxAngle})"
      >
        heat flux J
      </text>
      <line class="opt" x1={xOf(optShare)} x2={xOf(optShare)} y1={yTop} y2={plotB} />
      <circle class="opt-dot" cx={xOf(optShare)} cy={yOf(1)} r="4" />
      <text class="lab power-lab" x={xOf(optShare)} y={yTop - 5} text-anchor="middle">
        {optLabel}
      </text>

      <line class="cursor" x1={xOf(now.x)} x2={xOf(now.x)} y1={yTop} y2={plotB} />
      <circle class="cursor-dot" cx={xOf(now.x)} cy={yOf(powerShare(now.x))} r="3.5" />
      <circle class="cursor-dot eta-dot" cx={xOf(now.x)} cy={yOf(etaShare(now.x))} r="3" />
    </svg>
  </div>

  <div class="readouts">
    <div>Power<b>{fmt(now.power, 1)} W m⁻²</b></div>
    <div>Carnot efficiency<b>{fmt(now.eta * 100, 1)}%</b></div>
    <div>Entropy production σ<b>{fmt(now.entropyProduction * 1000, 1)} mW m⁻² K⁻¹</b></div>
    <div>ΔT remaining<b>{fmt(now.deltaT, 1)} K</b></div>
    <div>J at maximum power<b>≈ {fmt(optShare, 2)} R</b></div>
  </div>
  <p class="caption">
    Each line is scaled to its own maximum; the dashed vertical marks maximum power, the solid one
    your flux. R = {P.R} W m⁻², about the sunlight Earth absorbs ({cite(...SOURCES.absorbed)}); T<sub>
      c
    </sub>
    = {P.Tc} K, its emission temperature ({cite(...SOURCES.emission)}); ΔT<sub>max</sub> = {P.deltaTMax}
    K is illustrative. Model after {cite(SOURCES.maxPower)} §2.4.
  </p>
  <p class="caption">
    Here entropy production is P / T<sub>c</sub>, so it peaks at the same flux as power ({cite(
      SOURCES.carnot,
    )}, eq. 5). Outputs of this illustrative model, not estimates for Earth.
  </p>
  <p class="visually-hidden" aria-live="polite">{spoken}</p>
</div>

<style>
  .he {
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
    min-width: 120px;
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .caption {
    font-size: var(--text-xs);
    color: var(--muted);
    margin: 0;
  }

  .chart {
    position: relative;
    flex: 1;
    min-height: 180px;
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
  .line {
    fill: none;
    stroke-linejoin: round;
  }
  .flux {
    stroke: var(--ink-soft);
    stroke-width: 1.5;
    stroke-dasharray: 6 4;
  }
  .eta {
    stroke: var(--cool);
    stroke-width: 1.75;
    stroke-dasharray: 2 3;
  }
  .power {
    stroke: var(--warm);
    stroke-width: 2.75;
  }
  .lab {
    font-size: 11px;
    /* Halo so a label stays legible where it meets a line. */
    paint-order: stroke;
    stroke: var(--surface);
    stroke-width: 3px;
    stroke-linejoin: round;
  }
  .eta-lab {
    fill: var(--cool);
  }
  .flux-lab {
    fill: var(--ink-soft);
  }
  .power-lab {
    fill: var(--warm);
  }
  .opt {
    stroke: var(--warm);
    stroke-width: 1;
    stroke-dasharray: 3 3;
  }
  .opt-dot {
    fill: var(--warm);
    stroke: var(--surface);
    stroke-width: 1.5;
  }
  .cursor {
    stroke: var(--ink);
    stroke-width: 1;
  }
  .cursor-dot {
    fill: var(--ink);
    stroke: var(--surface);
    stroke-width: 1.5;
  }
  .eta-dot {
    fill: var(--cool);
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
      min-height: 230px;
    }
  }
</style>
