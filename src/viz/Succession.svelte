<script lang="ts">
  // Ch 7 view: illustrative recovery of a forest after clearing. Layout follows
  // mockups/ch7.html (right panel). Every value is a closed-form function of the years since
  // clearing; "Let it regrow" animates the slider, nothing else.
  // The view imports the model; the model never imports the view.
  import { onMount } from "svelte";
  import {
    DEFAULTS,
    DEFAULT_T,
    SAHARA_ET,
    SOURCES,
    T_RANGE,
    curve,
    state as stateAt,
  } from "../models/succession";
  import { getSource } from "../data";

  interface Props {
    /** initial years since clearing, yr (default 40, illustrative) */
    initialYears?: number;
  }

  let { initialYears = DEFAULT_T }: Props = $props();

  const uid = $props.id();

  // svelte-ignore state_referenced_locally
  let t = $state(initialYears);
  let playing = $state(false);
  let reducedMotion = $state(false);
  let visible = $state(true);
  let userActed = false;

  const P = DEFAULTS;
  /** Wall-clock length of a full regrowth from 0 to 400 yr, s. */
  const REGROW_S = 8;
  /** Model years per second of wall-clock time while regrowing. */
  const RATE = (T_RANGE.max - T_RANGE.min) / REGROW_S;
  /** Longest wall-clock gap counted in one frame, s (a stalled tab does not jump ahead). */
  const MAX_FRAME_S = 0.05;

  const clampT = (v: number) => Math.min(T_RANGE.max, Math.max(T_RANGE.min, v));
  const now = $derived(stateAt(clampT(t), P));

  /** Every key is in sources.json (an unknown key fails the build via getSource). */
  const cite = (key: string) => getSource(key).short;

  function fmt(v: number, digits: number): string {
    return Number.isFinite(v) ? v.toFixed(digits) : "–";
  }
  const pct = (v: number) => `${fmt(Math.min(100, Math.max(0, v * 100)), 0)}%`;
  /** Whole degrees from 10 °C up, one decimal below. */
  const degrees = (k: number) => `${fmt(k, k < 10 ? 1 : 0)} °C`;
  const years = (v: number) => `${Math.round(v)} yr`;

  // ---- Animation loop ---------------------------------------------------------------------
  let raf = 0;
  let last = 0;
  function frame(ts: number) {
    raf = 0;
    if (reducedMotion || !playing || !visible) return;
    if (last) {
      const next = t + Math.min((ts - last) / 1000, MAX_FRAME_S) * RATE;
      if (next >= T_RANGE.max) {
        t = T_RANGE.max;
        playing = false;
        return;
      }
      t = next;
    }
    last = ts;
    raf = requestAnimationFrame(frame);
  }
  $effect(() => {
    if (!reducedMotion && playing && visible) {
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
      if (reducedMotion) playing = false;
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
    playing = false;
    t = e.currentTarget.valueAsNumber;
  }

  function clearForest() {
    userActed = true;
    playing = false;
    t = T_RANGE.min;
  }

  function regrow() {
    userActed = true;
    if (reducedMotion) {
      t = T_RANGE.max;
      return;
    }
    if (playing) {
      playing = false;
      return;
    }
    if (t >= T_RANGE.max) t = T_RANGE.min;
    playing = true;
  }

  // ---- Chart geometry ---------------------------------------------------------------------
  let width = $state(0);
  let height = $state(0);
  const w = $derived(width > 0 ? width : 560);
  const h = $derived(height > 0 ? height : 240);
  const narrow = $derived(w < 440);
  const M = { l: 44, r: 14, t: 4, b: 34 };
  /** Band above the curves' plateau, where a label can sit clear of every line, px. */
  const BAND = 16;
  const yTop = M.t + BAND;
  const plotB = $derived(h - M.b);
  const plotR = $derived(w - M.r);
  const span = T_RANGE.max - T_RANGE.min;
  const xOf = (v: number) => M.l + ((plotR - M.l) * (v - T_RANGE.min)) / span;
  const yOf = (v: number) => plotB - (plotB - yTop) * Math.min(Math.max(v, 0), 1);

  const SAMPLES = 161;
  const run = curve(P, SAMPLES);
  const etShare = (et: number) => et / P.etMax;
  const saharaShare = SAHARA_ET / P.etMax;

  type Pt = { x: number; y: number };
  const toPts = (f: (i: number) => number): Pt[] =>
    run.map((s, i) => ({ x: xOf(s.t), y: yOf(f(i)) }));
  const capturedPts = $derived(toPts((i) => run[i].captured));
  const storedPts = $derived(toPts((i) => run[i].stored));
  const etPts = $derived(toPts((i) => etShare(run[i].et)));
  const saharaY = $derived(yOf(saharaShare));
  const path = (pts: Pt[]) =>
    pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("");

  const X_TICKS = [0, 100, 200, 300, 400];
  const Y_TICKS = [0, 0.5, 1];

  const markerX = $derived(xOf(now.t));

  // ---- Direct labels ----------------------------------------------------------------------
  // A small greedy placer: each label tries positions beside its own curve, nearest its
  // preferred year first, and takes the first whose box is clear of every line, of the
  // labels already placed and (if possible) of the vertical marker at t. Long text is tried
  // before short.
  interface Box {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
  }
  interface Placed {
    key: string;
    text: string;
    x: number;
    y: number;
    anchor: "start" | "end";
    box: Box;
  }
  /** Estimated advance of an 11 px sans-serif character, px (a little generous). */
  const CHAR_W = 6.3;
  const PAD = 2;

  function boxFor(x: number, y: number, text: string, anchor: "start" | "end"): Box {
    const tw = text.length * CHAR_W;
    return anchor === "start"
      ? { x0: x, x1: x + tw, y0: y - 9, y1: y + 3 }
      : { x0: x - tw, x1: x, y0: y - 9, y1: y + 3 };
  }
  function hitsLine(b: Box, pts: Pt[]): boolean {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const p = pts[i];
      if (Math.max(a.x, p.x) < b.x0 - PAD || Math.min(a.x, p.x) > b.x1 + PAD) continue;
      if (Math.max(a.y, p.y) >= b.y0 - PAD && Math.min(a.y, p.y) <= b.y1 + PAD) return true;
    }
    return false;
  }
  const overlaps = (a: Box, b: Box) =>
    !(a.x1 + 4 < b.x0 || b.x1 + 4 < a.x0 || a.y1 + 2 < b.y0 || b.y1 + 2 < a.y0);

  interface Spec {
    key: string;
    texts: string[];
    /** curve value (share of maximum) at a year */
    f: (yr: number) => number;
    /** preferred year */
    t0: number;
    /** years tried, where this curve is still apart from the others (the plateaus merge) */
    within: [number, number];
    /** placements tried at each year, in order */
    sides: ("below-start" | "above-start" | "above-end" | "below-end")[];
  }
  const specs = $derived<Spec[]>([
    {
      key: "et",
      texts: narrow ? ["to ET", "ET"] : ["radiation to ET", "to ET", "ET"],
      f: (yr) => etShare(stateAt(yr, P).et),
      t0: 35,
      within: [8, 90],
      sides: ["below-start", "above-end", "above-start", "below-end"],
    },
    {
      key: "stored",
      texts: ["exergy stored", "stored"],
      f: (yr) => stateAt(yr, P).stored,
      t0: 110,
      within: [40, 220],
      sides: ["below-start", "above-end", "above-start", "below-end"],
    },
    {
      key: "captured",
      texts: ["exergy captured", "captured"],
      f: (yr) => stateAt(yr, P).captured,
      t0: 60,
      within: [20, 130],
      sides: ["above-start", "above-end", "below-start", "below-end"],
    },
    {
      key: "sahara",
      texts: ["Sahara, 2%"],
      f: () => saharaShare,
      t0: 400,
      within: [0, 400],
      sides: ["above-end", "above-start"],
    },
  ]);

  const CANDIDATE_YEARS = Array.from({ length: 101 }, (_, i) => i * 4);

  function place(marker: number | null): Placed[] {
    const lines = [
      capturedPts,
      storedPts,
      etPts,
      [
        { x: M.l, y: saharaY },
        { x: plotR, y: saharaY },
      ],
    ];
    const placed: Placed[] = [];
    const inside = (b: Box) =>
      b.x0 >= M.l + 2 && b.x1 <= plotR - 2 && b.y0 >= 1 && b.y1 <= plotB - 2;
    const clear = (b: Box, useMarker: boolean) =>
      inside(b) &&
      !(useMarker && marker !== null && marker >= b.x0 - 5 && marker <= b.x1 + 5) &&
      !placed.some((p) => overlaps(p.box, b)) &&
      !lines.some((pts) => hitsLine(b, pts));
    for (const s of specs) {
      const years = CANDIDATE_YEARS.filter((y) => y >= s.within[0] && y <= s.within[1]).sort(
        (a, b) => Math.abs(a - s.t0) - Math.abs(b - s.t0),
      );
      let found: Placed | null = null;
      for (const useMarker of marker === null ? [false] : [true, false]) {
        for (const text of s.texts) {
          for (const yr of years) {
            const cx = xOf(yr);
            const cy = yOf(s.f(yr));
            for (const side of s.sides) {
              const anchor = side.endsWith("start") ? "start" : "end";
              const x = anchor === "start" ? cx + 3 : cx - 3;
              const y = side.startsWith("above") ? cy - 6 : cy + 13;
              const box = boxFor(x, y, text, anchor);
              if (clear(box, useMarker)) {
                found = { key: s.key, text, x, y, anchor, box };
                break;
              }
            }
            if (found) break;
          }
          if (found) break;
        }
        if (found) break;
      }
      if (!found) {
        // Nothing clear: preferred position, shortest text (the halo keeps it legible).
        const text = s.texts[s.texts.length - 1];
        const x = xOf(s.t0) + 3;
        const y = yOf(s.f(s.t0)) + 13;
        found = { key: s.key, text, x, y, anchor: "start", box: boxFor(x, y, text, "start") };
      }
      placed.push(found);
    }
    return placed;
  }

  // Place once for the chart's size; re-place only while the marker crosses a label.
  const basePlacement = $derived(place(null));
  const labels = $derived.by(() => {
    const mx = markerX;
    const hit = basePlacement.some((p) => mx >= p.box.x0 - 5 && mx <= p.box.x1 + 5);
    return hit ? place(mx) : basePlacement;
  });

  // ---- Text alternatives ------------------------------------------------------------------
  const liveLabel = $derived(
    `Line chart against years since clearing, 0 to 400, each line as a share of its maximum. ` +
      `Exergy captured rises quickly and levels off within about 50 years; exergy stored rises ` +
      `slowly, passing half its mature value at about 90 years; the share of incoming radiation ` +
      `to evapotranspiration rises from a bare-ground 2 percent (the Sahara's share, shown for reference) towards a mature forest's 70 ` +
      `percent. Marker at ${years(now.t)}: exergy captured ${pct(now.captured)} of its plateau, ` +
      `exergy stored ${pct(now.stored)} of a mature forest's, ${pct(now.et)} of radiation to ` +
      `evapotranspiration, surface ${degrees(now.cooling)} cooler than bare ground.`,
  );
  // The chart's label follows the regrowth but is not rewritten every frame: it updates once
  // the values have held still for a moment.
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
    `${years(now.t)} since clearing. Exergy captured ${pct(now.captured)} of its plateau; ` +
      `exergy stored ${pct(now.stored)} of a mature forest's; ${pct(now.et)} of incoming ` +
      `radiation to evapotranspiration; surface ${degrees(now.cooling)} cooler than bare ground.`,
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
  class="su"
  data-t={fmt(now.t, 2)}
  data-captured={fmt(now.captured, 6)}
  data-stored={fmt(now.stored, 6)}
  data-et={fmt(now.et, 6)}
  data-cooling={fmt(now.cooling, 4)}
>
  <div class="slider">
    <label for="{uid}-t">Years since clearing</label>
    <input
      id="{uid}-t"
      type="range"
      min={T_RANGE.min}
      max={T_RANGE.max}
      step="1"
      aria-valuetext="{Math.round(now.t)} years"
      value={Math.round(t)}
      oninput={onSlider}
    />
    <output for="{uid}-t" aria-live="off">{years(now.t)}</output>
  </div>

  <div class="row">
    <button type="button" class="btn" onclick={clearForest}>Clear the forest</button>
    <button type="button" class="btn" onclick={regrow}>
      {playing ? "Pause" : "Let it regrow"}
    </button>
    {#if reducedMotion}
      <p class="caption">Reduced motion: “Let it regrow” jumps straight to 400 years.</p>
    {/if}
  </div>

  <div class="chart" bind:this={chartEl} bind:clientWidth={width} bind:clientHeight={height}>
    <svg viewBox="0 0 {w} {h}" width="100%" height="100%" role="img" aria-label={ariaLabel}>
      {#each Y_TICKS as v (v)}
        <line class="grid" x1={M.l} x2={plotR} y1={yOf(v)} y2={yOf(v)} />
        <text class="tick" x={M.l - 6} y={yOf(v)} text-anchor="end" dominant-baseline="central">
          {v}
        </text>
      {/each}
      {#each X_TICKS as v (v)}
        <text class="tick" x={xOf(v)} y={plotB + 13} text-anchor="middle">{v}</text>
      {/each}
      <line class="axis" x1={M.l} x2={plotR} y1={plotB} y2={plotB} />
      <text class="tick" x={plotR} y={h - 5} text-anchor="end">years since clearing →</text>
      <text
        class="tick"
        transform="translate(12 {(yTop + plotB) / 2}) rotate(-90)"
        text-anchor="middle"
      >
        {plotB - yTop < 175 || narrow ? "share of maximum" : "share of each line's maximum"}
      </text>

      <line class="sahara" x1={M.l} x2={plotR} y1={saharaY} y2={saharaY} />
      <path class="line et" d={path(etPts)} />
      <path class="line captured" d={path(capturedPts)} />
      <path class="line stored" d={path(storedPts)} />

      <!-- Marker at t, drawn under the labels; the placer keeps labels clear of it where it can. -->
      <line class="marker" x1={markerX} x2={markerX} y1={yTop} y2={plotB} />
      <circle class="dot et-dot" cx={markerX} cy={yOf(etShare(now.et))} r="3.5" />
      <circle class="dot captured-dot" cx={markerX} cy={yOf(now.captured)} r="3.5" />
      <rect class="dot stored-dot" x={markerX - 4} y={yOf(now.stored) - 4} width="8" height="8" />

      {#each labels as l (l.key)}
        <text class="lab {l.key}-lab" x={l.x} y={l.y} text-anchor={l.anchor}>{l.text}</text>
      {/each}
    </svg>
  </div>

  <div class="readouts">
    <div>Exergy captured (of plateau)<b>{pct(now.captured)}</b></div>
    <div>Exergy stored (of mature)<b>{pct(now.stored)}</b></div>
    <div>Radiation to ET<b>{pct(now.et)}</b></div>
    <div>Surface cooler than bare ground<b>{degrees(now.cooling)}</b></div>
  </div>
  <p class="caption">
    Thin red line: exergy captured, as a share of its plateau. Thick green line (square marker):
    exergy stored in biomass and structure, as a share of a {T_RANGE.max}-year-old forest's. Dashed
    blue: the share of incoming radiation going to evapotranspiration (ET), scaled to a mature
    forest's {pct(P.etMax)}; dotted: the Sahara's {pct(SAHARA_ET)} on the same scale. Vertical line: the
    year on the slider.
  </p>
  <p class="caption">
    The curves are illustrative: their shapes follow {cite(SOURCES.review)} §7.7 (exergy captured levels
    off early while exergy stored keeps rising), which compares sites of different maturity; drawing both
    against time is this site's illustration, not fitted to data, and their time scales ({P.tauC},
    {P.tMid} and {P.tauE} years) and bare ground's {pct(P.et0)} are illustrative (a deliberately low value;
    bare ground in a wet climate evaporates far more). Mature forest {pct(P.etMax)} of radiation to ET,
    Sahara
    {pct(SAHARA_ET)}, and surfaces up to {P.coolingMax} °C cooler than their surroundings:
    {cite(SOURCES.review)} §7.6.1. The model takes that upper figure as a mature forest's cooling relative
    to bare ground and assumes cooling rises in step with ET. MODIS land-surface temperature and ET will
    replace these curves in a later phase.
  </p>
  <p class="visually-hidden" aria-live="polite">{spoken}</p>
</div>

<style>
  .su {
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
    min-width: 48px;
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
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
    min-height: 180px;
  }
  /* Short desktop windows: a smaller plot keeps the readouts in view. */
  @media (min-width: 800px) and (max-height: 480px) {
    .chart {
      min-height: 140px;
    }
  }
  .chart {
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
  .line {
    fill: none;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .captured {
    stroke: var(--warm);
    stroke-width: 1.75;
  }
  .stored {
    stroke: var(--life);
    stroke-width: 3.5;
  }
  .et {
    stroke: var(--cool);
    stroke-width: 2;
    stroke-dasharray: 6 4;
    stroke-linecap: butt;
  }
  .sahara {
    stroke: var(--ink-soft);
    stroke-width: 1;
    stroke-dasharray: 1 3;
  }
  .marker {
    stroke: var(--ink);
    stroke-width: 1;
  }
  .dot {
    stroke: var(--surface);
    stroke-width: 1.5;
  }
  .captured-dot {
    fill: var(--warm);
  }
  .stored-dot {
    fill: var(--life);
  }
  .et-dot {
    fill: var(--cool);
  }
  .lab {
    font-size: 11px;
    /* Halo so a label stays legible if it ever meets a line. */
    paint-order: stroke;
    stroke: var(--surface);
    stroke-width: 3px;
    stroke-linejoin: round;
  }
  .captured-lab {
    fill: var(--warm);
  }
  .stored-lab {
    fill: var(--life);
  }
  .et-lab {
    fill: var(--cool);
  }
  .sahara-lab {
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
      min-height: 230px;
    }
  }
</style>
