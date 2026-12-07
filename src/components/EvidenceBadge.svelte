<script lang="ts">
  import { getLink, type Tone } from "../data";

  interface Props {
    /** Chain link whose agreed rating to show (1–7). */
    link?: number;
    /** Explicit label, for a badge that rates no link (Ch 8). */
    label?: string;
    tone?: Tone;
  }

  let { link, label, tone }: Props = $props();

  const resolved = $derived.by(() => {
    if (label && tone) return { label, tone };
    if (link === undefined) throw new Error("EvidenceBadge needs a link, or a label and a tone");
    const l = getLink(link);
    return { label: label ?? l.rating, tone: l.tone };
  });
</script>

<!-- &nbsp; because Svelte trims a trailing plain space here. -->
<!-- prettier-ignore -->
<span class="badge {resolved.tone}" data-tone={resolved.tone}><span class="visually-hidden">Evidence:&nbsp;</span>{resolved.label}</span>

<style>
  .badge {
    display: inline-block;
    font-family: var(--font-sans);
    font-size: 11px;
    line-height: 1.5;
    padding: 1px 8px;
    border-radius: var(--radius-pill);
    color: var(--ink);
    white-space: nowrap;
  }
  .green {
    background: var(--badge-green);
  }
  .yellow {
    background: var(--badge-yellow);
  }
  .pink {
    background: var(--badge-pink);
  }
</style>
