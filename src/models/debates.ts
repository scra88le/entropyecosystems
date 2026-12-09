/**
 * Ch 8: open debates. Pure helpers for the comparison of the six rival extremum principles
 * (src/data/debates.json): validation of the data, filtering by framing, the selection kept
 * across a change of filter, and grouping of citations by source.
 *
 * There is no physics here and no parameters: the content (claims, evidence, objections, where
 * each principle fits, and their citations) lives in debates.json, and every citation's source
 * key must be in src/data/sources.json. The data module is not imported, so these functions
 * can be tested on fixtures; the view passes the real data in.
 *
 * Schema (one entry per principle)
 *   id, name, framing ("ecology" | "physics"), proponents,
 *   claim, evidence, objection, fits: { text, cite: [{ source, at? }, …] },
 *   chapters: chapter numbers (1–8) where the principle comes up.
 */

/** The framing a principle is usually argued in. */
export type Framing = "ecology" | "physics";

/** One citation: a key into sources.json and an optional locator, e.g. "§7.3". */
export interface Citation {
  source: string;
  at?: string;
}

/** A block of text with its citations. */
export interface Cited {
  text: string;
  cite: Citation[];
}

/** One rival principle. */
export interface Principle {
  id: string;
  name: string;
  framing: Framing;
  proponents: string;
  claim: Cited;
  evidence: Cited;
  objection: Cited;
  fits: Cited;
  /** chapter numbers, 1–8, where the principle comes up */
  chapters: number[];
}

/** The contents of debates.json. */
export interface Debates {
  principles: Principle[];
}

/** Filter choices, in display order. */
export type FilterId = "all" | Framing;

export const FILTERS: readonly { id: FilterId; label: string }[] = Object.freeze([
  { id: "all", label: "All" },
  { id: "physics", label: "Physics framing" },
  { id: "ecology", label: "Ecology framing" },
]);

/** The six principles compared in Ch 8 (CLAUDE.md), in the order listed there. */
export const PRINCIPLE_IDS: readonly string[] = Object.freeze([
  "max-exergy-storage",
  "max-exergy-degradation",
  "max-entropy-production",
  "min-dissipation",
  "max-power",
  "ascendency",
]);

/** The four cited blocks, in display order, with their headings. */
export const BLOCKS: readonly {
  key: "claim" | "evidence" | "objection" | "fits";
  label: string;
}[] = Object.freeze([
  { key: "claim", label: "Claim" },
  { key: "evidence", label: "Evidence" },
  { key: "objection", label: "Main objection" },
  { key: "fits", label: "Where it fits" },
]);

const FRAMINGS: readonly string[] = ["ecology", "physics"];
const MAX_CHAPTER = 8;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function nonEmpty(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

export interface ValidateOptions {
  /** True if a key is in sources.json. */
  hasSource: (key: string) => boolean;
  /** If given, the data must hold exactly these principle ids (any order). */
  ids?: readonly string[];
}

/**
 * Checks debates data against the schema and returns its principles.
 * @throws Error naming the principle and field at fault.
 */
export function validateDebates(data: unknown, { hasSource, ids }: ValidateOptions): Principle[] {
  if (!isObject(data) || !Array.isArray(data.principles)) {
    throw new Error("debates data must be an object with a principles array");
  }
  const seen = new Set<string>();
  data.principles.forEach((p: unknown, i: number) => {
    const where = `debates principle ${i + 1}`;
    if (!isObject(p)) throw new Error(`${where} is not an object`);
    if (!nonEmpty(p.id)) throw new Error(`${where}: id must be a non-empty string`);
    const at = `debates principle "${p.id}"`;
    if (seen.has(p.id)) throw new Error(`${at}: duplicate id`);
    seen.add(p.id);
    for (const f of ["name", "proponents"] as const) {
      if (!nonEmpty(p[f])) throw new Error(`${at}: ${f} must be a non-empty string`);
    }
    if (typeof p.framing !== "string" || !FRAMINGS.includes(p.framing)) {
      throw new Error(`${at}: framing must be "ecology" or "physics", got ${String(p.framing)}`);
    }
    for (const { key } of BLOCKS) {
      const b = p[key];
      if (!isObject(b) || !nonEmpty(b.text)) {
        throw new Error(`${at}: ${key}.text must be a non-empty string`);
      }
      if (!Array.isArray(b.cite) || b.cite.length === 0) {
        throw new Error(`${at}: ${key}.cite must list at least one citation`);
      }
      for (const c of b.cite as unknown[]) {
        if (!isObject(c) || !nonEmpty(c.source)) {
          throw new Error(`${at}: ${key}.cite has an entry without a source key`);
        }
        if (!hasSource(c.source)) {
          throw new Error(`${at}: ${key}.cite source "${c.source}" is not in sources.json`);
        }
        if (c.at !== undefined && typeof c.at !== "string") {
          throw new Error(`${at}: ${key}.cite "at" must be a string`);
        }
      }
    }
    const ch = p.chapters;
    if (
      !Array.isArray(ch) ||
      ch.length === 0 ||
      !ch.every((n) => Number.isInteger(n) && n >= 1 && n <= MAX_CHAPTER)
    ) {
      throw new Error(`${at}: chapters must be a non-empty list of chapter numbers 1–8`);
    }
  });
  if (ids) {
    const missing = ids.filter((id) => !seen.has(id));
    const extra = [...seen].filter((id) => !ids.includes(id));
    if (missing.length || extra.length) {
      throw new Error(
        `debates principles must be exactly ${ids.join(", ")}` +
          (missing.length ? `; missing ${missing.join(", ")}` : "") +
          (extra.length ? `; unexpected ${extra.join(", ")}` : ""),
      );
    }
  }
  return data.principles as Principle[];
}

/** The principles shown under a filter, in their original order. */
export function filterPrinciples(principles: readonly Principle[], filter: FilterId): Principle[] {
  return filter === "all" ? [...principles] : principles.filter((p) => p.framing === filter);
}

/**
 * The selection after a change of filter: the current one if it is still shown, else the
 * first shown, else null.
 */
export function selectionAfterFilter(
  principles: readonly Principle[],
  filter: FilterId,
  current: string | null,
): string | null {
  const shown = filterPrinciples(principles, filter);
  if (current !== null && shown.some((p) => p.id === current)) return current;
  return shown.length ? shown[0].id : null;
}

/**
 * Citations grouped by source, in order of first appearance, so that two locators in one
 * source read "Nielsen et al. 2020 Table 1, §7.3". Empty and repeated locators are dropped.
 */
export function groupCites(cites: readonly Citation[]): { source: string; at: string[] }[] {
  const out: { source: string; at: string[] }[] = [];
  for (const c of cites) {
    let g = out.find((x) => x.source === c.source);
    if (!g) {
      g = { source: c.source, at: [] };
      out.push(g);
    }
    if (c.at && c.at.trim() && !g.at.includes(c.at)) g.at.push(c.at);
  }
  return out;
}
