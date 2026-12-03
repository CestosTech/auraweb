import React from "react";

const RELOADED = "aura_chunk_reload_at";

/** A lazily loaded page whose file is gone after a new deploy. */
export function isChunkError(error: unknown) {
  const text = `${(error as any)?.name ?? ""} ${(error as any)?.message ?? ""}`;
  return /ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script failed|error loading dynamically/i.test(
    text,
  );
}

/**
 * Catches a crash anywhere in the app and shows a calm screen with a way
 * back, instead of a blank page. After a deploy an open tab can ask for a
 * page file that no longer exists; that case reloads once by itself.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: unknown }
> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown) {
    if (isChunkError(error)) {
      const last = Number(sessionStorage.getItem(RELOADED) || 0);
      if (Date.now() - last > 30_000) {
        sessionStorage.setItem(RELOADED, String(Date.now()));
        window.location.reload();
        return;
      }
    }
    console.error("Aura web crashed", error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const update = isChunkError(this.state.error);
    return (
      <main className="a-crash" role="alert">
        <h1>{update ? "Aura was updated" : "Something went wrong"}</h1>
        <p>
          {update
            ? "Reload to get the latest version."
            : "Sorry about that. Reload the page, or go back to the home page."}
        </p>
        <div className="a-crash-actions">
          <button className="a-button" onClick={() => window.location.reload()}>
            Reload
          </button>
          <button
            className="a-button secondary"
            onClick={() => {
              window.location.href = "/";
            }}
          >
            Home
          </button>
        </div>
      </main>
    );
  }
}
