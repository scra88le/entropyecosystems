/**
 * Causal-chain explorer logic (introduction).
 *
 * The argument is a chain of links 1…n. Breaking link k removes the cause of
 * every later link: link k and all links after it are "off". This module holds
 * only that bookkeeping and the message text; it has no DOM and no state.
 *
 * Links are numbered from 1, as on the page and in src/data/chain.json.
 * `broken` is the number of the broken link, or null when the chain is intact.
 */

/** The link after `link`, wrapping from the last back to the first. */
export function nextLink(link: number, count: number): number {
  return (link % count) + 1;
}

/** The link before `link`, wrapping from the first back to the last. */
export function prevLink(link: number, count: number): number {
  return ((link + count - 2) % count) + 1;
}

/** The links that lose their cause when `broken` breaks, in order. */
export function downstreamOf(broken: number | null, count: number): number[] {
  if (broken === null) return [];
  const out: number[] = [];
  for (let l = broken + 1; l <= count; l++) out.push(l);
  return out;
}

/** True if `link` is the broken link or downstream of it. */
export function isOff(link: number, broken: number | null): boolean {
  return broken !== null && link >= broken;
}

/** Joins items as "a, b and c" (British style, no serial comma). */
function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/**
 * The status line under the chain.
 * @param broken number of the broken link, or null
 * @param names link names, in order (names[0] is link 1)
 */
export function chainMessage(broken: number | null, names: string[]): string {
  const count = names.length;
  if (broken === null) {
    return "All seven links intact: sunlight is degraded through the full cascade, from convection to ecosystems.";
  }
  if (!Number.isInteger(broken) || broken < 1 || broken > count) {
    throw new RangeError(`No link ${broken} in a chain of ${count}`);
  }
  if (broken === count) {
    return `Link ${count} broken: the system still dissipates, but nothing holds it at a thermodynamic limit.`;
  }
  const down = downstreamOf(broken, count).map((l) => names[l - 1].toLowerCase());
  const verb =
    down.length === 1
      ? "loses its cause"
      : down.length === 2
        ? "lose their cause"
        : "all lose their cause";
  return `Link ${broken} broken: ${listJoin(down)} ${verb}.`;
}
