import { describe, expect, test } from "vitest";
import fixtures from "@/fixtures.json";
import { fixtureById } from "@/tests/chat-fixtures";
import { catalog } from "@server/catalog";
import {
  type Citation,
  type Evidence,
  attachCitations,
  evidenceOf,
  evidenceScope,
} from "@domain/citations";
import {
  GERMANY_DIP_QUESTION,
  STARTERS,
  explainQuestion,
  suggestions,
} from "@desk/questions";

const evidence = (citations: Citation[]): Evidence[] =>
  citations.map((c, i) => evidenceOf(c, i + 1, catalog));

describe("evidenceOf", () => {
  test("resolves a market and month", () => {
    expect(
      evidenceOf({ marketId: "de", period: "2026-03", label: "x" }, 1, catalog),
    ).toEqual({
      type: "resolved",
      index: 1,
      scope: {
        place: { type: "market", id: "de" },
        product: null,
        period: "2026-03",
      },
      label: "Germany · Mar 2026",
    });
  });

  test("names the product and defaults a missing month to the latest", () => {
    expect(evidenceOf({ productId: "veltrix" }, 2, catalog)).toEqual({
      type: "resolved",
      index: 2,
      scope: {
        place: { type: "portfolio" },
        product: "veltrix",
        period: "2026-05",
      },
      label: "Veltrix · Portfolio · May 2026",
    });
  });

  test("a market wins over its own region", () => {
    const source = evidenceOf({ marketId: "de", regionId: "eu" }, 1, catalog);
    expect(source).toMatchObject({
      type: "resolved",
      scope: { place: { type: "market", id: "de" } },
    });
  });

  test("a region alone resolves to the region", () => {
    const source = evidenceOf(
      { regionId: "apac", period: "2026-05" },
      1,
      catalog,
    );
    expect(source).toMatchObject({
      type: "resolved",
      scope: { place: { type: "region", id: "apac" } },
      label: "APAC · May 2026",
    });
  });

  test.each<[string, Citation]>([
    ["an unknown market", { marketId: "zz", label: "Mystery" }],
    ["an unknown region", { regionId: "mars", label: "Mystery" }],
    ["an unknown product", { productId: "widget", label: "Mystery" }],
    [
      "a month outside the data",
      { marketId: "de", period: "2027-01", label: "Mystery" },
    ],
    [
      "a market outside the region",
      { marketId: "de", regionId: "apac", label: "Mystery" },
    ],
    ["an empty citation", { label: "Mystery" }],
  ])("%s stays unresolved with its label", (_, citation) => {
    expect(evidenceOf(citation, 3, catalog)).toEqual({
      type: "unresolved",
      index: 3,
      label: "Mystery",
    });
  });

  test("an unresolved citation without a label is numbered", () => {
    expect(evidenceOf({}, 4, catalog)).toEqual({
      type: "unresolved",
      index: 4,
      label: "Source 4",
    });
    expect(evidenceOf({ marketId: "zz", label: "  " }, 5, catalog)).toEqual({
      type: "unresolved",
      index: 5,
      label: "Source 5",
    });
  });

  test("every citation in fixtures.json resolves", () => {
    const citations = [
      ...fixtures.fixtures,
      fixtures.default,
    ].flatMap<Citation>((fixture) => fixture.answer.citations);
    expect(citations.length).toBeGreaterThan(0);
    expect(
      evidence(citations).filter((source) => source.type === "unresolved"),
    ).toEqual([]);
  });
});

describe("attachCitations", () => {
  test("places the Germany sources on the sentences that name them", () => {
    const { text, citations } = fixtureById("germany-dip").answer;
    const sources = evidence(citations);
    const paragraphs = attachCitations(text, sources, catalog);
    expect(
      paragraphs.flatMap((p) => p.sentences.map((s) => s.text)).join(" "),
    ).toBe(text.replace(/\n{2,}/g, " "));
    expect(paragraphs[0]?.sentences.map((s) => s.sources)).toEqual([
      sources.slice(0, 2),
      sources.slice(2),
      [],
    ]);
  });

  test("splits paragraphs on blank lines and sentences after a stop", () => {
    const paragraphs = attachCitations(
      "One thing. Two things!\n\nThree “quoted”. four stays.",
      [],
      catalog,
    );
    expect(paragraphs).toEqual([
      {
        sentences: [
          { text: "One thing.", sources: [] },
          { text: "Two things!", sources: [] },
        ],
      },
      { sentences: [{ text: "Three “quoted”. four stays.", sources: [] }] },
    ]);
  });

  test("uses the place and year to distinguish claims about the same month", () => {
    const sources = evidence([
      { regionId: "apac", period: "2026-05" },
      { regionId: "eu", period: "2026-05" },
    ]);
    const paragraphs = attachCitations(
      "Europe in May 2025. APAC in May 2026. Europe in May 2026.",
      sources,
      catalog,
    );
    expect(paragraphs[0]?.sentences.map((s) => s.sources)).toEqual([
      [],
      [sources[0]],
      [sources[1]],
    ]);
  });

  test("the quarterly totals and two groups of flags each link to their own records", () => {
    const { text, citations } = fixtureById("at-risk").answer;
    const sources = evidence(citations);
    const paragraphs = attachCitations(text, sources, catalog);
    expect(paragraphs[0]?.sentences.map((s) => s.sources)).toEqual([
      sources.slice(0, 2),
      sources.slice(2, 6),
      sources.slice(6),
      [],
    ]);
  });

  test("matches a short month name as a whole word only", () => {
    const sources = evidence([{ marketId: "it", period: "2026-03" }]);
    const paragraphs = attachCitations(
      "Market share held. Sales fell in Mar. Results follow.",
      sources,
      catalog,
    );
    expect(paragraphs[0]?.sentences.map((s) => s.sources)).toEqual([
      [],
      sources,
      [],
    ]);
  });

  test("falls back to the place, then to the closing sentence", () => {
    const sources = evidence([
      { marketId: "it", period: "2025-01" },
      { marketId: "zz" },
    ]);
    const paragraphs = attachCitations(
      "Germany is fine.\n\nItaly slipped. That is all.",
      sources,
      catalog,
    );
    expect(paragraphs.map((p) => p.sentences.map((s) => s.sources))).toEqual([
      [[]],
      [sources.slice(0, 1), sources.slice(1)],
    ]);
  });

  test("a period-only source displays Portfolio without matching it as a place", () => {
    const sources = evidence([{ period: "2026-03" }]);
    expect(sources[0]?.label).toBe("Portfolio · Mar 2026");
    const paragraphs = attachCitations(
      "Portfolio sales grew. Growth was uneven.",
      sources,
      catalog,
    );
    expect(paragraphs[0]?.sentences.map((s) => s.sources)).toEqual([
      [],
      sources,
    ]);
  });
});

describe("evidenceScope", () => {
  test("one place over two months", () => {
    const sources = evidence(fixtureById("germany-dip").answer.citations);
    expect(evidenceScope(sources, catalog)).toBe("Germany · Feb – Mar 2026");
  });

  test("several places", () => {
    const sources = evidence(fixtureById("at-risk").answer.citations);
    expect(evidenceScope(sources, catalog)).toBe("7 places · Apr – May 2026");
  });

  test("a range across years keeps both years", () => {
    const sources = evidence([
      { marketId: "de", period: "2025-12" },
      { marketId: "de", period: "2026-02" },
    ]);
    expect(evidenceScope(sources, catalog)).toBe(
      "Germany · Dec 2025 – Feb 2026",
    );
  });

  test("nothing resolved", () => {
    expect(evidenceScope(evidence([{ marketId: "zz" }]), catalog)).toBe("");
    expect(evidenceScope([], catalog)).toBe("");
  });
});

describe("questions", () => {
  const portfolio = { type: "portfolio" } as const;

  test("only markets with a dedicated answer offer Explain", () => {
    expect(explainQuestion(catalog.markets.de)).toBe(GERMANY_DIP_QUESTION);
    for (const market of Object.values(catalog.markets)) {
      if (market.id !== "de") expect(explainQuestion(market)).toBeNull();
    }
  });

  test("only Germany and portfolio views suggest the Germany question", () => {
    const italy = suggestions([], { type: "market", id: "it" });
    expect(italy[0]).toBe("Give me a portfolio summary");
    expect(italy).not.toContain(GERMANY_DIP_QUESTION);
    expect(suggestions([], { type: "market", id: "de" })[0]).toBe(
      GERMANY_DIP_QUESTION,
    );
    expect(suggestions([], portfolio)[0]).toBe(GERMANY_DIP_QUESTION);
  });

  test("suggestions skip questions already asked", () => {
    expect(suggestions([GERMANY_DIP_QUESTION], portfolio)[0]).toBe(STARTERS[1]);
    expect(suggestions(STARTERS, portfolio)).toEqual([]);
  });

  test.each(STARTERS)("a fixture supports %s", (question) => {
    const keywords = fixtures.fixtures.flatMap((fixture) => fixture.keywords);
    const asked = question.toLowerCase();
    expect(keywords.some((word) => asked.includes(word))).toBe(true);
  });
});
