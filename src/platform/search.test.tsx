// The shared customer search ranker.
import { describe, expect, it } from "vitest";
import { Rank, itemFields, normalize, rankSearch, scoreMatch, suggestionFor, withinOneEdit } from "./search";

const dishes = [
  { id: "soup", name: "Pepper soup", description: "Spicy goat soup with jollof on the side" },
  { id: "jollof-special", name: "Special jollof rice" },
  { id: "jollof", name: "Jollof rice" },
  { id: "jollof-exact", name: "Jollof" },
  { id: "creme", name: "Crème brûlée" },
  { id: "chicken", name: "Fried chicken", category: "Grill" },
  { id: "cassava", name: "Cassava leaf", tags: ["local", "vegan"] },
];
const names = (q: string) => rankSearch(dishes, q, itemFields).map((h) => h.item.id);

describe("search ranking", () => {
  it("ignores case and accents", () => {
    expect(normalize("  Crème BRÛLÉE ")).toBe("creme brulee");
    expect(names("CREME")).toEqual(["creme"]);
    expect(names("brulee")).toEqual(["creme"]);
  });

  it("ranks exact name, then name prefix, then word prefix, then other fields", () => {
    expect(names("jollof")).toEqual(["jollof-exact", "jollof", "jollof-special", "soup"]);
    expect(scoreMatch("jollof", { name: "Jollof" })!.score).toBe(Rank.exact);
    expect(scoreMatch("jollof", { name: "Jollof rice" })!.score).toBe(Rank.namePrefix);
    expect(scoreMatch("jollof", { name: "Special jollof rice" })!.score).toBe(Rank.wordPrefix);
    expect(scoreMatch("jollof", { name: "Pepper soup", other: ["with jollof"] })!.score).toBe(Rank.other);
  });

  it("matches the start of words, in any order", () => {
    // Equal matches keep their original order.
    expect(names("ric jol")).toEqual(["jollof-special", "jollof"]);
    expect(names("chick")).toEqual(["chicken"]);
    expect(names("grill")).toEqual(["chicken"]);
    expect(names("vegan")).toEqual(["cassava"]);
  });

  it("forgives one typo in words of 5 letters or more, ranked below real matches", () => {
    expect(withinOneEdit("chiken", "chicken")).toBe(true); // missing letter
    expect(withinOneEdit("chikcen", "chicken")).toBe(true); // swapped neighbours
    expect(withinOneEdit("chocken", "chicken")).toBe(true); // wrong letter
    expect(withinOneEdit("chickenn", "chicken")).toBe(true); // extra letter
    expect(withinOneEdit("chkcen", "chicken")).toBe(false);
    const hit = scoreMatch("chiken", { name: "Fried chicken" })!;
    expect(hit.score).toBe(Rank.typo);
    expect(hit.suggestion).toBe("chicken");
    expect(names("frid chiken")).toEqual([]); // "frid" is too short to forgive
    expect(names("fried chiken")).toEqual(["chicken"]);
  });

  it("does not forgive typos in short words", () => {
    expect(names("rics")).toEqual([]);
    expect(scoreMatch("sopu", { name: "Pepper soup" })).toBeNull();
  });

  it("suggests the corrected word only when the best result came from a typo", () => {
    const typo = rankSearch(dishes, "casava", itemFields);
    expect(typo.map((h) => h.item.id)).toEqual(["cassava"]);
    expect(suggestionFor(typo)).toBe("cassava");
    expect(suggestionFor(rankSearch(dishes, "jollof", itemFields))).toBeUndefined();
  });

  it("returns everything for an empty query and nothing for no match", () => {
    expect(rankSearch(dishes, "   ", itemFields)).toHaveLength(dishes.length);
    expect(names("pizza")).toEqual([]);
  });
});
