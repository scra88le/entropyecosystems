<script lang="ts">
  // Ch 8 view: the six rival extremum principles, side by side. Layout follows
  // mockups/ch8.html (right panel). Content comes from src/data/debates.json; the helpers in
  // src/models/debates.ts validate it (a malformed file or unknown source key fails the build),
  // filter it and keep the selection across filters.
  import debatesData from "../data/debates.json" with { type: "json" };
  import {
    BLOCKS,
    FILTERS,
    PRINCIPLE_IDS,
    type FilterId,
    filterPrinciples,
    groupCites,
    selectionAfterFilter,
    validateDebates,
  } from "../models/debates";
  import { formatReference, getSource, sourceHref, sources, withBase } from "../data";

  const uid = $props.id();

  const principles = validateDebates(debatesData, {
    hasSource: (k) => Object.hasOwn(sources, k),
    ids: PRINCIPLE_IDS,
  });

  let filter = $state<FilterId>("all");
  let selectedId = $state<string | null>(principles[0]?.id ?? null);

  const shown = $derived(filterPrinciples(principles, filter));
  const selected = $derived(principles.find((p) => p.id === selectedId) ?? null);

  const framingLabel = (f: string) => (f === "physics" ? "Physics framing" : "Ecology framing");

  // Screen readers: one polite announcement per choice, and only after the reader acts.
  let spoken = $state("");

  // The detail card scrolls on its own in short panels: start each new principle at its top.
  let cardEl = $state<HTMLElement | null>(null);
  const toTop = () => {
    if (cardEl) cardEl.scrollTop = 0;
  };

  function choose(id: string) {
    selectedId = id;
    const p = principles.find((x) => x.id === id);
    if (p) spoken = `Showing ${p.name}.`;
    toTop();
  }

  function setFilter(id: FilterId) {
    filter = id;
    selectedId = selectionAfterFilter(principles, id, selectedId);
    const n = filterPrinciples(principles, id).length;
    const p = principles.find((x) => x.id === selectedId);
    const label = FILTERS.find((f) => f.id === id)?.label ?? "";
    spoken =
      `${label}: ${n} ${n === 1 ? "principle" : "principles"}.` + (p ? ` Showing ${p.name}.` : "");
    toTop();
  }

  /** Citations for one block, grouped by source, each with its full reference and link. */
  function citesFor(cite: { source: string; at?: string }[]) {
    return groupCites(cite).map((g, i) => {
      const s = getSource(g.source);
      return {
        key: g.source,
        // separator in the data, not from the each-block index (which can go stale on reorder)
        sep: i ? "; " : "",
        short: s.short,
        at: g.at.join(", "),
        href: sourceHref(s),
        title: formatReference(s),
      };
    });
  }
</script>

<div class="dx" data-filter={filter} data-selected={selectedId ?? ""}>
  <div class="row" role="group" aria-label="Filter principles by framing">
    {#each FILTERS as f (f.id)}
      <button
        type="button"
        class="btn"
        class:on={filter === f.id}
        aria-pressed={filter === f.id}
        onclick={() => setFilter(f.id)}
      >
        {f.label}
      </button>
    {/each}
  </div>

  <div class="body">
    <ul class="list" aria-label="Principles">
      {#each shown as p (p.id)}
        <li>
          <button
            type="button"
            class="item"
            class:on={p.id === selectedId}
            aria-pressed={p.id === selectedId}
            aria-controls="{uid}-detail"
            data-id={p.id}
            onclick={() => choose(p.id)}
          >
            <span class="name">{p.name}</span>
            <span class="who">{p.proponents}</span>
          </button>
        </li>
      {/each}
    </ul>

    <section
      id="{uid}-detail"
      bind:this={cardEl}
      class="card"
      aria-labelledby="{uid}-name"
      data-principle={selected?.id ?? ""}
    >
      {#if selected}
        <h2 id="{uid}-name">{selected.name}</h2>
        <p class="meta">
          {framingLabel(selected.framing)} · {selected.proponents}
        </p>
        <dl>
          {#each BLOCKS as b (b.key)}
            {@const cites = citesFor(selected[b.key].cite)}
            <dt>{b.label}</dt>
            <dd>
              {selected[b.key].text}
              <!-- prettier-ignore -->
              <span class="cites">({#each cites as c (c.key)}<span>{c.sep}<cite class="cite"><a href={c.href} title={c.title}>{c.short}</a>{c.at ? ` ${c.at}` : ""}</cite></span>{/each})</span>
            </dd>
          {/each}
        </dl>
        <p class="related">
          Related chapters:
          {#each selected.chapters as n, i (n)}
            <a href={withBase(`ch${n}/`)}>Ch {n}</a>{i < selected.chapters.length - 1 ? " · " : ""}
          {/each}
        </p>
      {:else}
        <p class="meta">No principle matches this filter.</p>
      {/if}
    </section>
  </div>

  <p class="caption">
    Framing: the field a principle is usually argued in. Each block's sources follow it: each link
    opens the source; hover for the full reference.
  </p>
  <p class="visually-hidden" aria-live="polite">{spoken}</p>
</div>

<style>
  .dx {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-height: 0;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }
  .btn {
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
  .btn:hover {
    background: var(--eq-bg);
  }
  .btn.on {
    background: var(--ink);
    color: #fff;
  }

  .body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .list {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: none;
  }
  .item {
    font: inherit;
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 2px 10px;
    flex-wrap: wrap;
    text-align: left;
    padding: 3px 8px 3px 10px;
    border: 0;
    border-left: 3px solid transparent;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--ink);
    cursor: pointer;
    font-size: 12px;
  }
  .item:hover {
    background: var(--eq-bg);
  }
  .item .who {
    color: var(--muted);
    font-size: 11px;
  }
  /* Selected: dark fill and a bar at the left edge (not colour alone). */
  .item.on {
    background: var(--ink);
    color: #fff;
    border-left-color: var(--sun);
  }
  .item.on .who {
    color: #d7dbe3;
  }

  .card {
    flex: 1;
    min-height: 120px;
    overflow: auto;
    background: var(--surface);
    border: 1px solid var(--rule);
    border-radius: var(--radius-sm);
    padding: 8px 10px;
    font-size: 12px;
  }
  .card h2 {
    font-size: 15px;
    line-height: 1.3;
    margin-bottom: 2px;
  }
  .meta {
    font-size: 11px;
    color: var(--muted);
    margin: 0;
  }
  dt {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
    margin-top: 6px;
  }
  dd {
    margin: 0;
  }
  .cites {
    font-size: 11px;
    color: var(--ink-soft);
  }
  .cite {
    font-style: normal;
  }
  .cite a,
  .related a {
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 2px;
  }
  .cite a:hover,
  .related a:hover {
    text-decoration-color: currentColor;
  }
  .related {
    font-size: 11px;
    color: var(--ink-soft);
    margin: 8px 0 0;
  }
  .caption {
    font-size: var(--text-xs);
    color: var(--muted);
    margin: 0;
  }

  /* A wide model panel: list and detail side by side, each scrolling on its own if needed. */
  @container model (min-width: 600px) {
    .body {
      display: grid;
      grid-template-columns: minmax(200px, 36%) 1fr;
      align-items: stretch;
    }
    .list {
      overflow: auto;
      min-height: 0;
      /* room for the focus ring inside the scrolling list */
      padding: 4px;
    }
    .item .who {
      flex-basis: 100%;
    }
  }

  /* Stacked (narrow panel): the card grows with its text rather than overlapping the caption. */
  @container model (max-width: 599.98px) {
    .body {
      flex: 1 0 auto;
    }
    .card {
      flex: 1 1 120px;
    }
  }

  /* Phones: stacked, larger touch targets, and the page scrolls rather than the card. */
  @media (max-width: 799.98px) {
    .btn,
    .item {
      min-height: 44px;
    }
    .btn {
      padding: 8px 14px;
    }
    .item .who {
      flex-basis: 100%;
    }
    .card {
      overflow: visible;
      flex: none;
    }
  }
</style>
