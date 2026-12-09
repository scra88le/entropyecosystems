import { describe, expect, it } from "vitest";
import {
  badgesFor,
  chapters,
  formatReference,
  getChapter,
  getSource,
  links,
  sourceHref,
  sources,
  withBase,
} from "./index";

// The agreed evidence ratings from CLAUDE.md. Change only when Anthony asks.
const agreed = [
  { link: 1, rating: "Established", tone: "green", chapters: [1] },
  { link: 2, rating: "Established", tone: "green", chapters: [2] },
  { link: 3, rating: "Weak link", tone: "pink", chapters: [3] },
  { link: 4, rating: "Supported", tone: "yellow", chapters: [3] },
  { link: 5, rating: "Strong (centrepiece)", tone: "green", chapters: [4] },
  { link: 6, rating: "Supported", tone: "yellow", chapters: [5] },
  { link: 7, rating: "Contested", tone: "pink", chapters: [6, 7] },
];

describe("chain.json", () => {
  it("matches the agreed evidence table exactly", () => {
    expect(
      links.map(({ link, rating, tone, chapters }) => ({ link, rating, tone, chapters })),
    ).toEqual(agreed);
  });
});

describe("chapters.json", () => {
  it("has chapters 1 to 8 in order", () => {
    expect(chapters.map((c) => c.chapter)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("agrees with chain.json about which chapter covers which link", () => {
    for (const link of links) {
      for (const n of link.chapters) {
        expect(getChapter(n).links).toContain(link.link);
      }
    }
    for (const chapter of chapters) {
      for (const n of chapter.links) {
        expect(links.find((l) => l.link === n)?.chapters).toContain(chapter.chapter);
      }
    }
  });

  it("gives every chapter at least one badge", () => {
    for (const chapter of chapters) expect(badgesFor(chapter).length).toBeGreaterThan(0);
  });
});

describe("badgesFor", () => {
  it("shows the rating alone for a single-link chapter", () => {
    expect(badgesFor(getChapter(4))).toEqual([{ label: "Strong (centrepiece)", tone: "green" }]);
  });

  it("prefixes link numbers when a chapter covers several links", () => {
    expect(badgesFor(getChapter(3))).toEqual([
      { label: "Link 3: Weak link", tone: "pink" },
      { label: "Link 4: Supported", tone: "yellow" },
    ]);
  });

  it("rates Ch 7 as link 7 is rated, not as the mock-up showed", () => {
    expect(badgesFor(getChapter(7))).toEqual([{ label: "Contested", tone: "pink" }]);
  });
});

describe("sources.json", () => {
  it("gives every source a DOI, or else a URL; articles a journal and books a publisher", () => {
    for (const source of Object.values(sources)) {
      if (source.doi !== undefined) expect(source.doi).toMatch(/^10\.\d{4,}\//);
      else expect(source.url).toMatch(/^https:\/\//);
      expect(source.journal ?? source.publisher).toBeTruthy();
    }
  });

  it("formats a book without a DOI", () => {
    expect(formatReference(getSource("morowitz1968"))).toMatch(
      /Ox Bow Press.*ISBN 0-918024-13-7\.$/,
    );
    expect(sourceHref(getSource("morowitz1968"))).toMatch(/^https:\/\/openlibrary\.org\//);
  });

  it("throws on an unknown key", () => {
    expect(() => getSource("nobody1999")).toThrow(/Unknown source key/);
  });
});

describe("withBase", () => {
  it("joins paths to the base with one slash", () => {
    expect(withBase("ch1/", "/entropyecosystems")).toBe("/entropyecosystems/ch1/");
    expect(withBase("/ch1/", "/entropyecosystems/")).toBe("/entropyecosystems/ch1/");
    expect(withBase("", "/entropyecosystems/")).toBe("/entropyecosystems/");
    expect(withBase("ch2/", "/")).toBe("/ch2/");
  });
});
