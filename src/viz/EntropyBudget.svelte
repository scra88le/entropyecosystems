<script lang="ts">
  // Ch 1 view: Earth's radiative entropy budget. Layout follows mockups/ch1.html (right panel).
  // The view imports the model; the model never imports the view.
  import {
    ALBEDO_RANGE,
    DEFAULT_ALBEDO,
    DEFAULT_SOLAR_TEMPERATURE,
    SOLAR_TEMPERATURE_RANGE,
    SOURCES,
    entropyBudget,
  } from "../models/entropyBudget";
  import sources from "../data/sources.json";

  interface Props {
    /** initial albedo, dimensionless (default 0.3, sourced) */
    initialAlbedo?: number;
    /** initial solar radiation temperature, K (default 5772, sourced) */
    initialSolarTemperature?: number;
  }

  let {
    initialAlbedo = DEFAULT_ALBEDO,
    initialSolarTemperature = DEFAULT_SOLAR_TEMPERATURE,
  }: Props = $props();

  const uid = $props.id();

  // Props seed the sliders once; after that the sliders own the state.
  // svelte-ignore state_referenced_locally
  let albedo = $state(initialAlbedo);
  // svelte-ignore state_referenced_locally
  let solarTemperature = $state(initialSolarTemperature);

  const budget = $derived(entropyBudget({ albedo, solarTemperature }));

  /** Fixed shared scale for both bars, W m⁻² K⁻¹ (as in the mock-up). */
  const SCALE_MAX = 1.7;
  const TICKS = [0, 0.5, 1, 1.5];
  /** Keyboard step for the solar-temperature slider, K. */
  const TEMP_KEY_STEP = 50;
  const UNIT = "W m⁻² K⁻¹";
  const UNIT_SPOKEN = "watts per square metre per kelvin";

  const cite = (key: keyof typeof sources) => sources[key].short;

  /** Format a number, never printing NaN or Infinity. */
  function fmt(v: number | null, digits: number): string {
    return v !== null && Number.isFinite(v) ? v.toFixed(digits) : "–";
  }

  function reset() {
    albedo = DEFAULT_ALBEDO;
    solarTemperature = DEFAULT_SOLAR_TEMPERATURE;
  }

  // The slider uses step 1 so the sourced default (5772 K, not on a 50 K grid from 3000 K)
  // is not snapped by the browser. Arrow keys move along the 50 K grid instead of 1 K.
  function onTempKey(e: KeyboardEvent) {
    const up = e.key === "ArrowUp" || e.key === "ArrowRight";
    const down = e.key === "ArrowDown" || e.key === "ArrowLeft";
    if (!up && !down) return;
    e.preventDefault();
    const { min, max } = SOLAR_TEMPERATURE_RANGE;
    const k = (solarTemperature - min) / TEMP_KEY_STEP;
    const next = min + TEMP_KEY_STEP * (up ? Math.floor(k) + 1 : Math.ceil(k) - 1);
    solarTemperature = Math.min(max, Math.max(min, next));
  }

  // Chart geometry, in CSS pixels of the measured container (fallback before hydration).
  let width = $state(0);
  let height = $state(0);
  const w = $derived(width > 0 ? width : 600);
  const h = $derived(height > 0 ? height : 260);

  const LABEL_X = 10;
  const BAR_X = 96;
  const narrow = $derived(w < 460);
  const barW = $derived(Math.max(40, w - BAR_X - 16));
  const noteLines = $derived(narrow ? 2 : 1);
  // Below the bars: 6 px to the axis, 12 px of tick labels, 22 px to the note's first line.
  const footer = $derived(6 + 12 + 22 + (noteLines - 1) * 15);
  const barH = $derived(Math.min(120, Math.max(18, (h - footer) * 0.25)));
  const gap = $derived(barH * 0.6);
  const groupTop = $derived(Math.max(12, (h - footer - (2 * barH + gap)) / 2));
  const y1 = $derived(groupTop);
  const y2 = $derived(groupTop + barH + gap);
  const axisY = $derived(y2 + barH + 6);
  const noteY = $derived(axisY + 12 + 22);

  const xOf = (v: number) => (barW * Math.min(Math.max(v, 0), SCALE_MAX)) / SCALE_MAX;
  const inW = $derived(Math.max(2, xOf(budget.entropyIn)));
  const outW = $derived(xOf(budget.entropyOut));

  const inLabel = $derived(`${fmt(budget.entropyIn, 3)} ${UNIT}`);
  const outLabel = $derived(`${fmt(budget.entropyOut, 2)} ${UNIT}`);
  // Rough text width at 12px; put the out label inside its bar only if it fits.
  const outLabelInside = $derived(outW > outLabel.length * 7 + 12);

  const times = $derived(budget.ratio === null ? null : Math.round(budget.ratio));
  const note = $derived(
    times === null
      ? ["No sunlight absorbed: no entropy flows either way"]
      : narrow
        ? ["Same energy flux both ways;", `entropy out ≈ ${times}× entropy in`]
        : [`Same energy flux both ways; entropy out ≈ ${times}× entropy in`],
  );

  // Screen readers: one labelled summary, 400 ms after the last change (not on load, and not
  // on every slider step). The visible readouts and slider outputs are not live regions.
  const summary = $derived(
    `Absorbed sunlight ${fmt(budget.absorbedFlux, 0)} watts per square metre; ` +
      `emission temperature ${fmt(budget.emissionTemperature, 0)} kelvin; ` +
      `net entropy export ${fmt(budget.netExport, 2)} ${UNIT_SPOKEN}; ` +
      `exergy share ${fmt(budget.exergyShare * 100, 0)} percent.`,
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

  const ariaLabel = $derived(
    `Bar chart of radiative entropy fluxes. Entropy in with sunlight: ${fmt(budget.entropyIn, 3)}; ` +
      `entropy out as heat: ${fmt(budget.entropyOut, 2)} ${UNIT_SPOKEN}` +
      (times === null ? "." : `; entropy out is about ${times} times entropy in.`),
  );
</script>

<div class="eb">
  <div class="slider">
    <label for="{uid}-albedo">Albedo</label>
    <input
      id="{uid}-albedo"
      type="range"
      min={ALBEDO_RANGE.min}
      max={ALBEDO_RANGE.max}
      step="0.01"
      bind:value={albedo}
    />
    <output for="{uid}-albedo" aria-live="off">{fmt(albedo, 2)}</output>
  </div>
  <div class="slider">
    <label for="{uid}-tsun">Solar temperature</label>
    <input
      id="{uid}-tsun"
      type="range"
      min={SOLAR_TEMPERATURE_RANGE.min}
      max={SOLAR_TEMPERATURE_RANGE.max}
      step="1"
      aria-valuetext="{fmt(solarTemperature, 0)} kelvin"
      bind:value={solarTemperature}
      onkeydown={onTempKey}
    />
    <output for="{uid}-tsun" aria-live="off">{fmt(solarTemperature, 0)} K</output>
  </div>

  <div class="row">
    <button type="button" class="reset" onclick={reset}>Reset</button>
    <p class="caption">
      Slider ranges are illustrative. Defaults: S = 1361 W m⁻² and T☉ = 5772 K ({cite(
        SOURCES.solarConstant,
      )}), albedo 0.3 ({cite(SOURCES.albedo)}).
    </p>
  </div>

  <div class="chart" bind:clientWidth={width} bind:clientHeight={height}>
    <svg
      viewBox="0 0 {w} {h}"
      width="100%"
      height="100%"
      role="img"
      aria-label={ariaLabel}
      preserveAspectRatio="xMinYMin meet"
    >
      {#each TICKS as t (t)}
        <line class="grid" x1={BAR_X + xOf(t)} x2={BAR_X + xOf(t)} y1={y1 - 6} y2={axisY} />
        <text class="tick" x={BAR_X + xOf(t)} y={axisY + 12} text-anchor="middle">{t}</text>
      {/each}
      <text class="tick" x={LABEL_X} y={axisY + 12}>{UNIT}</text>

      <text class="name" x={LABEL_X} y={y1 + barH / 2} dominant-baseline="central">Entropy in</text>
      <rect class="in" x={BAR_X} y={y1} width={inW} height={barH} />
      <text class="val" x={BAR_X + inW + 6} y={y1 + barH / 2} dominant-baseline="central">
        {inLabel}
      </text>

      <text class="name" x={LABEL_X} y={y2 + barH / 2} dominant-baseline="central">
        Entropy out
      </text>
      <rect class="out" x={BAR_X} y={y2} width={outW} height={barH} />
      <text
        class={outLabelInside ? "val inside" : "val"}
        x={BAR_X + (outLabelInside ? 6 : outW + 6)}
        y={y2 + barH / 2}
        dominant-baseline="central"
      >
        {outLabel}
      </text>

      {#each note as line, i (i)}
        <text class="note" x={LABEL_X} y={noteY + i * 15}>{line}</text>
      {/each}
    </svg>
  </div>

  <div class="readouts">
    <div>Absorbed J<b>{fmt(budget.absorbedFlux, 0)} W m⁻²</b></div>
    <div>Emission Tₑ<b>{fmt(budget.emissionTemperature, 0)} K</b></div>
    <div>Net entropy export σ<b>{fmt(budget.netExport, 2)} {UNIT}</b></div>
    <div>
      Exergy share of sunlight<b>{fmt(budget.exergyShare * 100, 0)}%</b>
    </div>
  </div>
  <p class="visually-hidden" aria-live="polite">{spoken}</p>
</div>

<style>
  .eb {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-height: 0;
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
  .reset {
    font: inherit;
    font-size: 12px;
    padding: 3px 10px;
    border: 1px solid var(--ink);
    border-radius: var(--radius-sm);
    background: var(--surface);
    color: var(--ink);
    cursor: pointer;
    flex: none;
  }
  .reset:hover {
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
    min-height: 190px;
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
  .tick {
    font-size: 10px;
    fill: var(--ink-soft);
    font-variant-numeric: tabular-nums;
  }
  .name {
    font-size: 12px;
    fill: var(--ink);
  }
  .in {
    fill: var(--sun);
    /* Outline so the pale bar reaches 3:1 against white (WCAG 1.4.11). */
    stroke: #9a6215;
    stroke-width: 1;
  }
  .out {
    fill: var(--cool);
  }
  .val {
    font-size: 12px;
    fill: var(--ink-soft);
    font-variant-numeric: tabular-nums;
  }
  .val.inside {
    fill: #fff;
  }
  .note {
    font-size: 11px;
    fill: var(--ink-soft);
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
    .reset {
      min-height: 44px;
      padding: 8px 14px;
    }
    .slider input {
      height: 32px;
    }
  }
</style>
