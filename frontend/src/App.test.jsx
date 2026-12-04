import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "./App.jsx";

const state = {
  binders: [{
    id: "binder-1",
    name: "Test Binder",
    rows: 3,
    cols: 3,
    color: "#0f0f11",
    pages: [{ id: "page-1", pageNumber: 1, slots: {} }],
  }],
  library: [{
    id: "card-1",
    name: "Pikachu",
    imagePath: "/media/pikachu.png",
    createdAt: "2024-01-01T00:00:00.000Z",
    language: "IT",
    lowPrice: 1.5,
    folderId: null,
    cardUrl: null,
  }],
  recentlyDeleted: [],
  folders: [],
};

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => "application/json" },
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("loads state and renders the binder workspace", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(state)));
    render(<App />);

    expect(await screen.findAllByText("Test Binder")).not.toHaveLength(0);
    expect(screen.getByText("Libreria Carte")).toBeTruthy();
    expect(screen.getByText("Pikachu")).toBeTruthy();
  });

  it("shows a recoverable error when state loading fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: "Database unavailable" }, 500)));
    render(<App />);

    expect(await screen.findByText(/Impossibile caricare i dati: Database unavailable/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Riprova" })).toBeTruthy();
    consoleError.mockRestore();
  });
});
