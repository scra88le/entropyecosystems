<script lang="ts">
  // Ch 5 view: a four-level food chain with a fixed transfer efficiency. Layout follows
  // mockups/ch5.html (right panel). Static: every value is a closed-form function of ε.
  // The view imports the model; the model never imports the view.
  import {
    DEFAULT_EPS,
    DEFAULT_F0,
    DEFAULT_LEVELS,
    EPS_RANGE,
    LEVEL_NAMES,
    SOURCES,
    THRESHOLD_TOLERANCE,
    flows,
    levelsWithAtLeast,
    notPassedOn,
  } from "../models/foodChain";
  import { getSource } from "../data";

  interface Props {
    /** initial transfer efficiency ε, percent (default 10, "roughly a tenth") */
    initialPercent?: number;
  }

  let { initialPercent = DEFAULT_EPS * 100 }: Props = $props();

  const uid = $props.id();

  // svelte-ignore state_referenced_locally
  let percent = $state(initialPercent);
  const eps = $derived(Math.min(EPS_RANGE.max, Math.max(EPS_RANGE.min, Math.round(percent) / 100)));
  const F = $derived(flows(DEFAULT_F0, eps, DEFAULT_LEVELS));
  const losses = $derived(notPassedOn(F));
  const reaching = $derived(levelsWithAtLeast(F));
  const top = $derived(F[F.length - 1]);

  /** Every key is in sources.json (an unknown key fails the build via getSource). */
  const cite = (...keys: readonly string[]) => keys.map((k) => getSource(k).short).join("; ");

  /** Two decimals below 10 units, whole units above. */
  function units(v: number): string {
    if (!Number.isFinite(v)) return "–";
    return v < 10 - 1e-9 ? v.toFixed(2) : v.toFixed(0);
  }
  const below1 = (v: number) => v < 1 - THRESHOLD_TOLERANCE;

  // ---- Geometry ------------------------------------------------------------------------------
  let width = $state(0);
  let height = $state(0);
  const w = $derived(width > 0 ? width : 560);
  const h = $derived(height > 0 ? height : 260);
  const narrow = $derived(w < 440);
  const M = { l: 10, r: 10, t: 22 };
  /** Rows under the flow area: loss values, then level name and flow. */
  const LABEL_ROWS = $derived(narrow ? 50 : 52);
  const colW = $derived((w - M.l - M.r) / DEFAULT_LEVELS);
  /** The first loss value carries "not passed on" only where the column has room for it. */
  const longLoss = $derived(colW >= 130);
  const barW = $derived(Math.min(46, Math.max(18, colW * 0.3)));
  const flowTop = $derived(M.t + 14);
  const flowBottom = $derived(h - LABEL_ROWS - 14);
  /** Producers' bar fills 70% of the flow area; heights ∝ √flux from there. */
  const scale = $derived((0.7 * (flowBottom - flowTop)) / Math.sqrt(DEFAULT_F0));
  const cy = $derived(flowTop + 0.36 * (flowBottom - flowTop));
  /** Loss branches: width ∝ √loss, largest possible (F₀ (1 − ε_min)) about a fifth of a column. */
  const lossScale = $derived(Math.min(30, colW * 0.2) / Math.sqrt(DEFAULT_F0));

  const levels = $derived(
    F.map((v, i) => {
      const bh = Math.max(2, Math.sqrt(v) * scale);
      const x = M.l + i * colW + (colW - barW) / 2;
      return { i, v, x, cx: x + barW / 2, y: cy - bh / 2, h: bh, faint: below1(v) };
    }),
  );

  const transfers = $derived(
    losses.map((loss, i) => {
      const from = levels[i];
      const to = levels[i + 1];
      const bandH = to.h;
      const lw = Math.max(2, Math.sqrt(loss) * lossScale);
      const lx = from.x + barW + 6;
      const ly = cy + bandH / 2 + 3;
      return {
        i,
        loss,
        band: { x: from.x + barW, y: cy - bandH / 2, w: to.x - from.x - barW, h: bandH },
        branch: { x: lx, y: ly, w: lw, h: Math.max(4, flowBottom - 6 - ly) },
        arrow: `M${lx - 3},${flowBottom - 6}L${lx + lw + 3},${flowBottom - 6}L${lx + lw / 2},${flowBottom}Z`,
        labelX: lx + lw / 2,
      };
    }),
  );

  // ---- Text alternatives ---------------------------------------------------------------------
  const ariaLabel = $derived(
    `Food chain diagram at transfer efficiency ${Math.round(eps * 100)} percent. ` +
      levels
        .map((l) => `${LEVEL_NAMES[l.i]}: ${units(l.v)} units${l.faint ? ", below 1 unit" : ""}`)
        .join("; ") +
      `. Not passed on at each transfer: ${losses.map(units).join(", ")} units.`,
  );

  // Screen readers: one summary, 400 ms after the last change, and not on load.
  const summary = $derived(
    `Transfer efficiency ${Math.round(eps * 100)} percent. ${units(top)} units reach top ` +
      `predators. ${reaching} of ${DEFAULT_LEVELS} levels have at least 1 unit. ` +
      `${Math.round((1 - eps) * 100)} percent not passed on per transfer.`,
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

<div class="fc" data-top={top.toFixed(6)} data-levels={reaching} data-eps={eps.toFixed(2)}>
  <div class="slider">
    <label for="{uid}-e">Transfer efficiency, ε</label>
    <input
      id="{uid}-e"
      type="range"
      min={EPS_RANGE.min * 100}
      max={EPS_RANGE.max * 100}
      step="1"
      aria-valuetext="{Math.round(eps * 100)} percent"
      bind:value={percent}
    />
    <output for="{uid}-e" aria-live="off">{Math.round(eps * 100)}%</output>
  </div>

  <div class="chart" bind:clientWidth={width} bind:clientHeight={height}>
    <svg viewBox="0 0 {w} {h}" width="100%" height="100%" role="img" aria-label={ariaLabel}>
      <defs>
        <pattern
          id="{uid}-hatch"
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="5" height="5" class="hatch-bg" />
          <line x1="0" y1="0" x2="0" y2="5" class="hatch-line" />
        </pattern>
      </defs>

      <text class="title" x={M.l + 2} y={14}>
        {narrow ? "Energy flow up the chain" : "Energy flow up the chain (units per unit time)"}
      </text>

      {#each transfers as t (t.i)}
        <rect
          class="band"
          x={t.band.x}
          y={t.band.y}
          width={Math.max(0, t.band.w)}
          height={t.band.h}
        />
        <rect
          class="branch"
          x={t.branch.x}
          y={t.branch.y}
          width={t.branch.w}
          height={t.branch.h}
          fill="url(#{uid}-hatch)"
        />
        <path class="arrow" d={t.arrow} />
        <text
          class="loss-lab"
          x={t.labelX}
          y={flowBottom + 13}
          text-anchor={t.i === 0 && longLoss ? "start" : "middle"}
        >
          {units(t.loss)}{t.i === 0 && longLoss ? " not passed on" : ""}
        </text>
      {/each}

      {#each levels as l (l.i)}
        <rect class="level" class:faint={l.faint} x={l.x} y={l.y} width={barW} height={l.h} />
        {#if l.faint}
          <text class="faint-lab" x={l.cx} y={l.y - 6} text-anchor="middle">below 1 unit</text>
        {/if}
        <text class="name" x={l.cx} y={h - 22} text-anchor="middle">
          {narrow && l.i === 3 ? "Top pred." : LEVEL_NAMES[l.i]}
        </text>
        <text class="value" class:faint-text={l.faint} x={l.cx} y={h - 8} text-anchor="middle">
          {units(l.v)}
        </text>
      {/each}
    </svg>
  </div>

  <ul class="legend">
    <li><span class="sw sw-level" aria-hidden="true"></span>Level: energy flowing in</li>
    <li><span class="sw sw-band" aria-hidden="true"></span>Passed on to the next level</li>
    <li>
      <span class="sw sw-branch" aria-hidden="true"></span>Not passed on: respired as heat by
      consumers, or to detritus and decomposers
    </li>
  </ul>

  <div class="readouts">
    <div>Reaching top predators<b>{units(top)} units</b></div>
    <div>Levels with ≥ 1 unit<b>{reaching} of {DEFAULT_LEVELS}</b></div>
    <div>Not passed on per transfer<b>{Math.round((1 - eps) * 100)}%</b></div>
  </div>
  <p class="caption">
    Primary production {DEFAULT_F0} units (illustrative, arbitrary units). Bar and band heights and branch
    widths ∝ √flux, so small flows stay visible. Grey bars: levels below 1 unit.
  </p>
  <p class="caption">
    F<sub>n</sub> = F<sub>0</sub> ε<sup>n</sup>, after {cite(SOURCES.trophicDynamics)}. Default ε of
    roughly a tenth: {cite(SOURCES.tenth)} §4; the slider range is illustrative. Decomposers dissipate
    most of what reaches them as heat.
  </p>
  <p class="visually-hidden" aria-live="polite">{spoken}</p>
</div>

<style>
  .fc {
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
  .level {
    fill: var(--life);
  }
  .level.faint {
    fill: #c9c4b5;
    stroke: var(--ink-soft);
    stroke-width: 1;
    stroke-dasharray: 2 2;
  }
  .band {
    fill: var(--life-light);
    fill-opacity: 0.45;
  }
  .branch {
    stroke: var(--warm);
    stroke-width: 1;
  }
  :global(.fc .hatch-bg) {
    fill: #f6dcd3;
  }
  :global(.fc .hatch-line) {
    stroke: var(--warm);
    stroke-width: 2;
  }
  .arrow {
    fill: var(--warm);
  }
  .name {
    font-size: 11px;
    fill: var(--ink);
  }
  .value,
  .loss-lab,
  .faint-lab {
    font-size: 10.5px;
    fill: var(--ink-soft);
    font-variant-numeric: tabular-nums;
  }
  .loss-lab {
    fill: var(--warm);
  }
  .faint-lab {
    fill: var(--ink-soft);
    font-style: italic;
  }
  .faint-text {
    font-style: italic;
  }

  .legend {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
    font-size: var(--text-xs);
    color: var(--ink-soft);
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .sw {
    display: inline-block;
    flex: none;
    width: 14px;
    height: 10px;
    border-radius: 2px;
  }
  .sw-level {
    background: var(--life);
  }
  .sw-band {
    background: color-mix(in srgb, var(--life-light) 45%, white);
  }
  .sw-branch {
    border: 1px solid var(--warm);
    background: repeating-linear-gradient(45deg, var(--warm) 0 1.5px, #f6dcd3 1.5px 3.5px);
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
