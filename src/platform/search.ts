// Customer search ranking, shared by every place customers look for
// restaurants, dishes, groceries and shop items. Case and accent are ignored,
// words match by prefix and a single typo is forgiven in longer words.

/** "Crème Brûlée" -> "creme brulee". */
export function normalize(text: unknown) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

const wordsOf = (text: string) => normalize(text).split(/[^a-z0-9]+/).filter(Boolean);

/** True when a and b differ by at most one insert, delete, change or swap of neighbours. */
export function withinOneEdit(a: string, b: string) {
  if (a === b) return true;
  const la = a.length,
    lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    // One change, or one swap of two neighbours.
    if (a.slice(i + 1) === b.slice(i + 1)) return true;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** How well a result matches, best first. */
export const Rank = {
  exact: 100,
  namePrefix: 80,
  wordPrefix: 60,
  nameContains: 50,
  typo: 40,
  other: 20,
} as const;

export type SearchFields = {
  /** The title customers know it by. */
  name: unknown;
  /** Description, cuisine, category, tags: matched last. */
  other?: unknown[];
};

export type SearchHit<T> = { item: T; score: number; suggestion?: string };

/**
 * Score one result for a query, or null when it does not match.
 * `suggestion` is the corrected query when a typo was forgiven.
 */
export function scoreMatch(query: string, fields: SearchFields): { score: number; suggestion?: string } | null {
  const q = normalize(query),
    tokens = wordsOf(query);
  if (!tokens.length) return null;
  const name = normalize(fields.name),
    nameWords = wordsOf(name),
    otherWords = (fields.other ?? []).flatMap((v) => (Array.isArray(v) ? v : [v])).flatMap((v) => wordsOf(String(v ?? "")));
  if (name === q) return { score: Rank.exact };
  if (name.startsWith(q)) return { score: Rank.namePrefix };
  let worst: number = Rank.wordPrefix,
    typoFixed = false;
  const corrected: string[] = [];
  for (const token of tokens) {
    let best = 0,
      fix = token;
    if (nameWords.some((w) => w.startsWith(token))) best = Rank.wordPrefix;
    else if (token.length >= 3 && name.includes(token)) best = Rank.nameContains;
    else {
      const near = token.length >= 5 ? nameWords.find((w) => withinOneEdit(token, w)) : undefined;
      if (near) {
        best = Rank.typo;
        fix = near;
        typoFixed = true;
      } else if (otherWords.some((w) => w.startsWith(token))) best = Rank.other;
      else if (token.length >= 5) {
        const nearOther = otherWords.find((w) => withinOneEdit(token, w));
        if (nearOther) {
          best = Rank.other - 5;
          fix = nearOther;
          typoFixed = true;
        }
      }
    }
    if (!best) return null;
    worst = Math.min(worst, best);
    corrected.push(fix);
  }
  return typoFixed ? { score: worst, suggestion: corrected.join(" ") } : { score: worst };
}

/** Matching results, best first; ties keep their original order. */
export function rankSearch<T>(items: T[], query: string, fieldsOf: (item: T) => SearchFields): SearchHit<T>[] {
  if (!normalize(query)) return items.map((item) => ({ item, score: 0 }));
  return items
    .map((item, index) => ({ item, index, match: scoreMatch(query, fieldsOf(item)) }))
    .filter((r) => r.match)
    .sort((a, b) => b.match!.score - a.match!.score || a.index - b.index)
    .map(({ item, match }) => ({ item, score: match!.score, ...(match!.suggestion ? { suggestion: match!.suggestion } : {}) }));
}

/** The corrected query to offer, when the best results only matched through a typo. */
export function suggestionFor(hits: SearchHit<unknown>[]) {
  const best = hits[0];
  return best && best.score <= Rank.typo ? best.suggestion : undefined;
}

/** Search fields for a dish, grocery or shop item. */
export const itemFields = (r: Record<string, any>): SearchFields => ({
  name: r.title || r.name,
  other: [r.description, r.categoryLabel, r.category, r.subcategory, r.brand, r.make, r.model, r.cuisine, r.tags],
});

/** Search fields for a restaurant or shop. */
export const placeFields = (r: Record<string, any>): SearchFields => ({
  name: r.name || r.title,
  other: [r.description, r.tagline, r.cuisine, r.cuisineType, r.category, r.neighborhood, r.tags],
});
