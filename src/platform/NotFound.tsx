import React, { useState } from "react";
import { Search } from "lucide-react";
import { go } from "./context";
import { useSeo } from "./seo";
import { Key, useT } from "./i18n";

const sections: [string, Key][] = [
  ["/", "nav.food"],
  ["/groceries", "nav.groceries"],
  ["/lifestyle", "nav.shopping"],
  ["/homes", "nav.homes"],
  ["/motors", "nav.motors"],
  ["/services", "nav.services"],
  ["/events", "nav.events"],
  ["/community", "nav.community"],
];

/** Shown for any path the app has no page for. */
export function NotFound() {
  const tr = useT(),
    [q, setQ] = useState("");
  useSeo({ title: "Page not found", description: tr("notFound.body"), noindex: true });
  const follow = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    go(href);
  };
  return (
    <section className="a-page a-not-found" aria-labelledby="not-found-title">
      <span className="a-eyebrow">{tr("notFound.eyebrow")}</span>
      <h1 id="not-found-title">{tr("notFound.title")}</h1>
      <p>{tr("notFound.body")}</p>
      <form
        role="search"
        className="a-not-found-search"
        onSubmit={(e) => {
          e.preventDefault();
          const term = q.trim();
          go(term ? `/?q=${encodeURIComponent(term)}` : "/");
        }}
      >
        <label htmlFor="not-found-q" className="a-sr-only">
          {tr("notFound.searchLabel")}
        </label>
        <input
          id="not-found-q"
          type="search"
          value={q}
          maxLength={120}
          placeholder={tr("notFound.searchPlaceholder")}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="submit" className="a-button">
          <Search size={16} aria-hidden="true" />
          {tr("notFound.search")}
        </button>
      </form>
      <p>
        <a className="a-button secondary" href="/" onClick={(e) => follow(e, "/")}>
          {tr("notFound.home")}
        </a>
      </p>
      <h2>{tr("notFound.popular")}</h2>
      <ul className="a-not-found-links">
        {sections.map(([href, key]) => (
          <li key={href}>
            <a href={href} onClick={(e) => follow(e, href)}>
              {tr(key)}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
