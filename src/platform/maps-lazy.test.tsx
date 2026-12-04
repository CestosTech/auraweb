// The Google Maps code is split out of the first download: Location.tsx shows
// a placeholder, then loads LocationMaps.tsx on demand.
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("../utils/commandApi", () => ({ command: vi.fn() }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: null }, app: {} }));

import { SmallMap, formatDistance, formatDuration } from "./Location";

describe("maps load on demand", () => {
  it("shows a sized placeholder, then the map component", async () => {
    const { container } = render(<SmallMap markers={[]} height={200} />);
    const placeholder = container.querySelector('[aria-busy="true"]') as HTMLElement;
    expect(placeholder?.style.height).toBe("200px");
    // No key in tests, so the loaded component shows its no-map message.
    expect(await screen.findByText(/Map is unavailable/)).toBeTruthy();
  });

  it("route helpers stay usable without loading maps", () => {
    expect(formatDuration(30 * 60)).toBe("30 min");
    expect(formatDistance(2500)).toBe("2.5 km");
  });
});
