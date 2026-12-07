import chainData from "./chain.json" with { type: "json" };
import chaptersData from "./chapters.json" with { type: "json" };
import sourcesData from "./sources.json" with { type: "json" };

export type Tone = "green" | "yellow" | "pink";

export interface Link {
  link: number;
  name: string;
  claim: string;
  rating: string;
  tone: Tone;
  chapters: number[];
  /** Explorer text: what drives this link. */
  cause: string;
  /** Explorer text: the model that tests it. */
  model: string;
  /** Explorer text: what follows from it. */
  consequence: string;
  /** Explorer text: the second law's part in it. */
  role: string;
  /** Keys into sources.json backing this link's explorer text. */
  sources: string[];
}

export interface Badge {
  label: string;
  tone: Tone;
}

export interface Chapter {
  chapter: number;
  slug: string;
  kicker: string;
  title: string;
  links: number[];
  /** Explicit badge for a chapter that does not rate a link (Ch 8). */
  badge?: Badge;
  /** Build phase in which the chapter's argument and model are ported. */
  phase: number;
  /** Name of the chapter's live model. */
  model: string;
}

export interface Intro {
  slug: string;
  kicker: string;
  title: string;
  phase: number;
  model: string;
}

export interface Source {
  short: string;
  authors: string;
  year: number;
  title: string;
  journal: string;
  volume?: string;
  issue?: string;
  article?: string;
  pages?: string;
  doi: string;
}

export const links = chainData.links as Link[];
export const chapters = chaptersData.chapters as Chapter[];
export const intro = chaptersData.intro as Intro;
export const sources = sourcesData as Record<string, Source>;

export function getLink(n: number): Link {
  const link = links.find((l) => l.link === n);
  if (!link) throw new Error(`No link ${n} in chain.json`);
  return link;
}

export function getChapter(n: number): Chapter {
  const chapter = chapters.find((c) => c.chapter === n);
  if (!chapter) throw new Error(`No chapter ${n} in chapters.json`);
  return chapter;
}

/**
 * The evidence badges a chapter shows. Ratings come only from chain.json.
 * A chapter covering several links prefixes each badge with its link number.
 */
export function badgesFor(chapter: Chapter): Badge[] {
  if (chapter.badge) return [chapter.badge];
  const several = chapter.links.length > 1;
  return chapter.links.map((n) => {
    const link = getLink(n);
    return {
      label: several ? `Link ${n}: ${link.rating}` : link.rating,
      tone: link.tone,
    };
  });
}

export function getSource(key: string): Source {
  const source = sources[key];
  if (!source) throw new Error(`Unknown source key "${key}": add it to sources.json`);
  return source;
}

/** The full reference for a source, as shown in tooltips and source lists. */
export function formatReference(s: Source): string {
  const vol = s.volume && (s.issue ? `${s.volume}(${s.issue})` : s.volume);
  const where = [vol, s.article ?? s.pages].filter(Boolean).join(", ");
  return `${s.authors} (${s.year}). ${s.title}. ${s.journal}${where ? ` ${where}` : ""}. doi:${s.doi}`;
}

/** "Chapter 1" or "Chapters 6–7": where a link is tested. */
export function chapterLabel(link: Link): string {
  const cs = link.chapters;
  if (cs.length === 1) return `Chapter ${cs[0]}`;
  return `Chapters ${cs[0]}–${cs[cs.length - 1]}`;
}

/** Joins a site-relative path to the configured base, e.g. withBase("ch1/"). */
export function withBase(path: string, base: string = import.meta.env.BASE_URL): string {
  return `${base.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}
