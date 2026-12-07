<script lang="ts">
  // The introduction's causal-chain explorer: step through the seven links, or break one
  // and see which links downstream lose their cause. Ported from mockups/index.html.
  import { chapterLabel, formatReference, getSource, links, withBase } from "../data";
  import { chainMessage, isOff, nextLink, prevLink } from "../models/chain";
  import EvidenceBadge from "./EvidenceBadge.svelte";

  const count = links.length;
  const names = links.map((l) => l.name);
  /** Auto-advance interval for "Step through", ms. */
  const STEP_MS = 2600;

  let selected = $state(1);
  let broken = $state<number | null>(null);
  let stepping = $state(false);
  let reducedMotion = $state(false);
  /** Text for the hidden live region: set on the reader's own selections, not by Step through. */
  let announcement = $state("");
  let stepButton = $state<HTMLButtonElement>();
  let nextButton = $state<HTMLButtonElement>();

  const link = $derived(links[selected - 1]);
  const message = $derived(chainMessage(broken, names));
  const linkSources = $derived(link.sources.map((key) => ({ key, ...getSource(key) })));

  $effect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion = mq.matches;
    const onChange = () => {
      // Move focus off "Step through" before it is removed, so it is not dropped to the page.
      if (mq.matches && document.activeElement === stepButton) nextButton?.focus();
      reducedMotion = mq.matches;
      if (reducedMotion) stepping = false;
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  });

  $effect(() => {
    if (!stepping) return;
    const id = setInterval(() => (selected = nextLink(selected, count)), STEP_MS);
    return () => clearInterval(id);
  });

  function select(n: number) {
    stepping = false;
    selected = n;
    const l = links[n - 1];
    announcement = `Link ${n} of ${count}: ${l.name}. Evidence: ${l.rating}.`;
  }

  function toggleBreak() {
    stepping = false;
    broken = broken === selected ? null : selected;
  }

  function restoreAll() {
    if (broken === null) return;
    stepping = false;
    broken = null;
  }

  function status(n: number): string {
    if (broken === n) return "broken";
    if (isOff(n, broken)) return "no cause";
    return "";
  }
</script>

<div class="explorer">
  <div class="flow">
    <div class="end sun" aria-hidden="true">
      <b>Sun</b><span>~5,800 K</span><span>low-entropy light →</span>
    </div>
    <div class="earth">
      <div class="lab">
        <span>Earth system: the gradient is degraded through a cascade of structures</span>
        <span class="hint">select a link</span>
      </div>
      <ol class="chain" aria-label="The seven links of the argument">
        {#each links as l (l.link)}
          {@const off = isOff(l.link, broken)}
          <li>
            <button
              type="button"
              class="node {l.tone}"
              class:sel={l.link === selected}
              class:off
              aria-pressed={l.link === selected}
              onclick={() => select(l.link)}
            >
              <small>Link {l.link}</small>
              <span class="name">{l.name}</span>
              <!-- Rating in words, so colour is not the only signal; an off node shows its status. -->
              {#if status(l.link)}
                <small class="foot">
                  {status(l.link)}<span class="visually-hidden">; evidence: {l.rating}</span>
                </small>
              {:else}
                <small class="foot">
                  <span class="visually-hidden">Evidence:&nbsp;</span>{l.rating}
                </small>
              {/if}
            </button>
          </li>
        {/each}
      </ol>
    </div>
    <div class="end space" aria-hidden="true">
      <b>Space</b><span>~3 K</span><span>→ heat out at ~255 K</span>
    </div>
  </div>
  <p class="temps">
    Sun ~5,800 K: effective temperature 5772 K (<a
      href={`https://doi.org/${getSource("prsa2016").doi}`}
      title={formatReference(getSource("prsa2016"))}
    >
      {getSource("prsa2016").short}
    </a>). Space ~3 K: the cosmic microwave background, 2.725 K (<a
      href={`https://doi.org/${getSource("fixsen2009").doi}`}
      title={formatReference(getSource("fixsen2009"))}
    >
      {getSource("fixsen2009").short}
    </a>). Heat out at ~255 K: Earth's emission temperature, at which a blackbody sheds the sunlight
    Earth absorbs (<a
      href={`https://doi.org/${getSource("stephens2015").doi}`}
      title={formatReference(getSource("stephens2015"))}
    >
      {getSource("stephens2015").short}
    </a>;
    <a
      href={`https://doi.org/${getSource("codata2018").doi}`}
      title={formatReference(getSource("codata2018"))}
    >
      {getSource("codata2018").short}
    </a>).
  </p>

  <div class="controls">
    <button
      type="button"
      aria-label="Previous link"
      onclick={() => select(prevLink(selected, count))}
    >
      ◀
    </button>
    <button
      type="button"
      aria-label="Next link"
      bind:this={nextButton}
      onclick={() => select(nextLink(selected, count))}
    >
      ▶
    </button>
    {#if !reducedMotion}
      <button
        type="button"
        class="step"
        bind:this={stepButton}
        class:on={stepping}
        aria-pressed={stepping}
        onclick={() => (stepping = !stepping)}
      >
        {stepping ? "Pause" : "Step through"}
      </button>
    {/if}
    <button type="button" onclick={toggleBreak}>
      {broken === selected ? `Restore link ${selected}` : `Break link ${selected}`}
    </button>
    <!-- aria-disabled rather than disabled: a focused button that becomes disabled loses focus. -->
    <button type="button" onclick={restoreAll} aria-disabled={broken === null}>Restore all</button>
    <a class="go" href={withBase("ch1/")}>Begin: Chapter 1 →</a>
  </div>

  <p class="msg" aria-live="polite">{message}</p>
  <p class="visually-hidden" aria-live="polite">{announcement}</p>

  <section class="det" aria-label="Selected link">
    <h3>
      <span>{link.link} · {link.name}</span>
      <EvidenceBadge link={link.link} />
      <span class="ch">{chapterLabel(link)}</span>
    </h3>
    <div class="f">
      <span>Cause</span>
      <p>{link.cause}</p>
    </div>
    <div class="f">
      <span>Model</span>
      <p>{link.model}</p>
    </div>
    <div class="f wide">
      <span>Consequence</span>
      <p>{link.consequence}</p>
    </div>
    <div class="f wide law">
      <span>Role of the second law</span>
      <p>{link.role}</p>
    </div>
    {#if linkSources.length > 0}
      <p class="f wide srcs">
        Sources:
        {#each linkSources as s, i (s.key)}
          <a href={`https://doi.org/${s.doi}`} title={formatReference(s)}>{s.short}</a>{i <
          linkSources.length - 1
            ? " · "
            : ""}
        {/each}
      </p>
    {/if}
  </section>
</div>

<style>
  .explorer {
    display: flex;
    flex-direction: column;
    gap: 9px;
    flex: 1;
    min-height: 0;
  }

  .flow {
    display: flex;
    gap: 8px;
    align-items: stretch;
  }
  .end {
    width: 76px;
    flex: none;
    border-radius: 8px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
    font-size: var(--text-xs);
    padding: 4px;
    line-height: 1.3;
  }
  .end b {
    display: block;
    font-family: var(--font-serif);
    font-weight: normal;
    font-size: var(--text-md);
  }
  .sun {
    background: radial-gradient(circle at 50% 40%, var(--sun-light), var(--sun));
    color: #5a3a00;
  }
  .space {
    background: var(--ink);
    color: #cfd3dc;
  }
  .earth {
    flex: 1;
    min-width: 0;
    border: 1px dashed #b8b2a2;
    border-radius: 8px;
    padding: 6px 10px 10px;
  }
  .lab {
    font-size: var(--text-xs);
    color: var(--muted);
    margin-bottom: 6px;
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }

  .chain {
    list-style: none;
    display: grid;
    /* minmax(0, …): columns may shrink below their longest word; names hyphenate instead. */
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 12px;
  }
  .chain li {
    position: relative;
    display: flex;
  }
  .chain li:not(:last-child)::after {
    content: "→";
    position: absolute;
    right: -11px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--muted);
    pointer-events: none;
  }
  .node {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    font: inherit;
    font-size: var(--text-sm);
    line-height: 1.3;
    text-align: left;
    color: var(--ink);
    border-radius: var(--radius);
    padding: 6px 5px;
    min-height: 66px;
    overflow-wrap: break-word;
    hyphens: auto;
    border: 2px solid transparent;
    cursor: pointer;
  }
  .node small {
    display: block;
    font-size: 10px;
    line-height: 1.25;
    /* Darker than --muted so it passes AA on the pink and yellow fills too. */
    color: #4f4b40;
  }
  .node .foot {
    margin-top: auto;
    padding-top: 3px;
  }
  .node.green {
    background: var(--badge-green);
  }
  .node.yellow {
    background: var(--badge-yellow);
  }
  .node.pink {
    background: var(--badge-pink);
  }
  .node.sel {
    border-color: var(--ink);
  }
  .node.off {
    background: #e9e6de;
    color: #555;
  }
  .node.off .name {
    text-decoration: line-through;
  }

  .temps {
    font-size: var(--text-xs);
    color: var(--muted);
    margin: 0;
  }
  .temps a,
  .srcs a {
    color: inherit;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 2px;
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }
  .controls button,
  .go {
    font: inherit;
    font-size: 12px;
    padding: 3px 10px;
    border: 1px solid var(--ink);
    background: var(--surface);
    color: var(--ink);
    border-radius: var(--radius-sm);
    cursor: pointer;
    text-decoration: none;
  }
  .controls button.on {
    background: var(--ink);
    color: #fff;
  }
  .controls button[aria-disabled="true"] {
    opacity: 0.45;
    cursor: default;
  }
  .go {
    margin-left: auto;
    background: var(--ink);
    color: #fff;
  }

  .msg {
    font-size: 12px;
    background: var(--note-bg);
    border: 1px solid var(--note-rule);
    border-radius: var(--radius-sm);
    padding: 5px 9px;
    margin: 0;
  }

  .det {
    flex: 1;
    min-height: 0;
    overflow: auto;
    background: var(--surface);
    border: 1px solid var(--rule);
    border-radius: var(--radius);
    padding: 10px 14px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 22px;
    align-content: start;
  }
  .det h3 {
    grid-column: 1 / -1;
    font-size: 18px;
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
  }
  .ch {
    font-family: var(--font-sans);
    font-size: var(--text-xs);
    color: var(--muted);
  }
  .f span {
    display: block;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
  }
  .f p {
    margin: 0;
  }
  .wide {
    grid-column: 1 / -1;
  }
  .law {
    background: var(--eq-bg);
    border-radius: var(--radius-sm);
    padding: 7px 9px;
    margin-top: 2px;
  }
  .srcs {
    font-size: var(--text-xs);
    color: var(--muted);
    margin: 0;
  }

  /* Narrower model panel (desktop windows under ~1270 px, tablets): two rows of links, with
     the Sun and Space caps above and below. The panel is a size container (ChapterLayout). */
  @container model (max-width: 759.98px) {
    .flow {
      flex-direction: column;
    }
    .end {
      width: auto;
      flex-direction: row;
      gap: 8px;
      padding: 4px 10px;
    }
    .end b {
      display: inline;
    }
    .chain {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      row-gap: 10px;
    }
    .chain li:nth-child(4)::after {
      content: none;
    }
  }

  /* Phone-width panel: the chain runs down the page. */
  @container model (max-width: 439.98px) {
    .hint {
      display: none;
    }
    .chain {
      grid-template-columns: 1fr;
      gap: 14px;
    }
    .chain li:not(:last-child)::after,
    .chain li:nth-child(4)::after {
      content: "↓";
      right: auto;
      left: 50%;
      top: auto;
      bottom: -14px;
      transform: translateX(-50%);
      line-height: 14px;
    }
    .node {
      min-height: 44px;
    }
    .det {
      grid-template-columns: 1fr;
    }
    .go {
      margin-left: 0;
    }
  }

  /* Touch screens and phones: larger targets. */
  @media (max-width: 799.98px) {
    .controls button,
    .go {
      min-height: 44px;
      min-width: 44px;
      padding: 8px 14px;
    }
  }

  /* Hide "Step through" before the island loads, too; the script also stops it. */
  @media (prefers-reduced-motion: reduce) {
    .step {
      display: none;
    }
  }
</style>
