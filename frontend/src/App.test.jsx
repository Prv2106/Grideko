import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import App from "./App.jsx";
import { setLanguage } from "./i18n/index.js";

const state = {
  binders: [{
    id: "binder-1",
    name: "Test Binder",
    rows: 3,
    cols: 3,
    color: "#0f0f11",
    shelfId: "shelf-1",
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
  shelves: [
    { id: "shelf-1", name: "Pokémon", createdAt: "2024-01-01T00:00:00.000Z" },
    { id: "shelf-2", name: "Yu-Gi-Oh!", createdAt: "2024-01-01T00:00:00.000Z" },
  ],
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
  // These tests exercise the binder view; the shelf has its own tests below.
  beforeEach(() => {
    localStorage.setItem("grideko.shelfOnStart", "false");
    localStorage.setItem("grideko.updateNotice", "false"); localStorage.setItem("grideko.updateCheck", "false");
  });

  it("shows the update notice at launch, then offers a newer version from GitHub", async () => {
    localStorage.setItem("grideko.updateNotice", "true");
    localStorage.setItem("grideko.updateCheck", "true");
    const url = "https://github.com/Prv2106/Grideko/releases/tag/v99.0.0";
    vi.stubGlobal("fetch", vi.fn(async (endpoint) =>
      jsonResponse(endpoint === "/api/updates" ? { current: "3.0.1", latest: "99.0.0", newer: true, url } : state)));
    const open = vi.fn();
    vi.stubGlobal("open", open);
    render(<App />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Non ricordarmelo più" }));
    const notice = screen.getByRole("dialog", { name: "Controllo aggiornamenti" });
    fireEvent.click(within(notice).getByRole("button", { name: "Chiudi" }));
    expect(localStorage.getItem("grideko.updateNotice")).toBe("false");
    await screen.findByText("È disponibile Grideko 99.0.0.");
    fireEvent.click(screen.getByRole("button", { name: "Scarica" }));
    expect(open).toHaveBeenCalledWith(url);
  });

  it("a Mac copy that can replace itself offers 'Restart to update'", async () => {
    localStorage.setItem("grideko.updateCheck", "true");
    const fetchMock = vi.fn(async (endpoint) => jsonResponse(endpoint === "/api/updates"
      ? { current: "3.0.1", latest: "99.0.0", newer: true, url: "https://github.com/x", installable: true }
      : endpoint === "/api/updates/install" ? { ok: true } : state));
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Riavvia per aggiornare" }));
    await screen.findByText("Scarico l'aggiornamento… Grideko si riavvierà da solo.");
    expect(fetchMock.mock.calls.find(([endpoint]) => endpoint === "/api/updates/install")[1].method).toBe("POST");
  });

  it("never asks GitHub when the update check is off", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(state));
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    await screen.findAllByText("Test Binder");
    expect(fetchMock.mock.calls.map(([endpoint]) => endpoint)).not.toContain("/api/updates");
  });

  it("marks the app no-motion when the Animations setting is off", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(state)));
    localStorage.setItem("grideko.animations", "false");
    const { container } = render(<App />);
    await screen.findAllByText("Test Binder");
    expect(container.querySelector(".app.no-motion")).toBeTruthy();
    localStorage.removeItem("grideko.animations");
  });

  it("refits the binder when the workspace changes size", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(state)));
    const { container } = render(<App />);
    await screen.findAllByText("Test Binder");
    const body = container.querySelector(".workspace-body");
    expect(body.style.getPropertyValue("--zoom")).toBe("0.4"); // jsdom lays nothing out: the minimum zoom.
    const observers = [...ResizeObserver.instances].filter((o) => o.target === body);
    // Border box: the scrollbar a manual zoom-in brings must not count as a resize and undo the zoom.
    expect(observers.map((o) => o.options)).toEqual([{ box: "border-box" }]);
    Object.defineProperty(body, "offsetWidth", { configurable: true, value: 1600 });
    Object.defineProperty(body, "offsetHeight", { configurable: true, value: 1000 });
    act(() => observers.forEach((o) => o.callback([])));
    expect(Number(body.style.getPropertyValue("--zoom"))).toBeGreaterThan(1);
  });

  it("loads state and renders the binder workspace", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(state)));
    render(<App />);

    expect(await screen.findAllByText("Test Binder")).not.toHaveLength(0);
    expect(screen.getByText("Libreria carte")).toBeTruthy();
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

  it("fills an empty pocket from the library picker, then undoes the removal", async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      if (options.method === "PUT") return jsonResponse({ ok: true });
      return jsonResponse(structuredClone(state));
    });
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<App />);
    await screen.findAllByText("Test Binder");

    // Empty pocket click opens the picker instead of the pocket editor.
    fireEvent.click(container.querySelector(".pocket.empty"));
    const picker = screen.getByRole("dialog", { name: /Scegli una carta per la tasca/ });
    fireEvent.click(within(picker).getByTitle('Metti "Pikachu" nella tasca'));

    expect(screen.queryByRole("dialog", { name: /Scegli una carta/ })).toBeNull();
    const placed = container.querySelector(".pocket-grid img");
    expect(placed.getAttribute("src")).toBe("/thumbs/pikachu.png");
    await vi.waitFor(() => {
      const put = fetchMock.mock.calls.find(([, options]) => options?.method === "PUT");
      expect(JSON.parse(put[1].body)).toEqual({ slots: { 0: "card-1" } });
    });

    fireEvent.click(screen.getByText("Rimuovi"));
    expect(container.querySelector(".pocket-grid img")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    expect(container.querySelector(".pocket-grid img")).toBeTruthy();
    // Place, remove and undo are saved in order; the undo restores the card on the server too.
    await vi.waitFor(() => {
      const puts = fetchMock.mock.calls.filter(([, options]) => options?.method === "PUT").map(([, options]) => JSON.parse(options.body));
      expect(puts).toEqual([{ slots: { 0: "card-1" } }, { slots: {} }, { slots: { 0: "card-1" } }]);
    });
  });

  it("keeps error toasts until dismissed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fetchMock = vi.fn(async (url, options = {}) => {
        if (options.method === "POST") return jsonResponse({ error: "Disco pieno" }, 500);
        return jsonResponse(structuredClone(state));
      });
      vi.stubGlobal("fetch", fetchMock);
      render(<App />);
      await screen.findAllByText("Test Binder");
      fireEvent.click(screen.getByRole("button", { name: /^Pagina$/ }));
      expect(await screen.findByText(/Disco pieno/)).toBeTruthy();
      vi.advanceTimersByTime(10000);
      expect(screen.getByText(/Disco pieno/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("files pasted images in the Ritagli folder, creating it once", async () => {
    const created = { id: "folder-clip", name: "Ritagli", createdAt: "2024-01-01T00:00:00.000Z" };
    const fetchMock = vi.fn(async (url, options = {}) => {
      if (url === "/api/folders") return jsonResponse(created, 201);
      if (url === "/api/library/upload") {
        return jsonResponse({ ...state.library[0], id: `pasted-${Math.random()}`, name: "Carta Incollata", folderId: options.body.get("folderId") }, 201);
      }
      return jsonResponse(structuredClone(state));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    await screen.findAllByText("Test Binder");

    const paste = () => {
      const event = new Event("paste", { cancelable: true });
      const file = new File(["png"], "image.png", { type: "image/png" });
      event.clipboardData = { items: [{ type: "image/png", getAsFile: () => file }] };
      window.dispatchEvent(event);
    };
    paste();
    await vi.waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url === "/api/library/upload")).toHaveLength(1));
    paste();
    await vi.waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url === "/api/library/upload")).toHaveLength(2));

    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/folders")).toHaveLength(1);
    for (const [, options] of fetchMock.mock.calls.filter(([url]) => url === "/api/library/upload")) {
      expect(options.body.get("folderId")).toBe("folder-clip");
    }
  });

  it("leaves a pasted image to the open pocket window instead of the clippings folder", async () => {
    const filled = structuredClone(state);
    filled.binders[0].pages[0].slots = { 0: "card-1" };
    const fetchMock = vi.fn(async (url) => {
      if (url === "/api/library/card-1/image") return jsonResponse({ ...filled.library[0], imagePath: "/media/photo.png" });
      return jsonResponse(structuredClone(filled));
    });
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<App />);
    await screen.findAllByText("Test Binder");
    fireEvent.click(container.querySelector(".pocket:not(.empty)"));
    await screen.findByRole("dialog", { name: "Gestisci tasca" });

    const event = new Event("paste", { cancelable: true });
    const file = new File(["png"], "image.png", { type: "image/png" });
    event.clipboardData = { items: [{ type: "image/png", getAsFile: () => file }] };
    window.dispatchEvent(event);
    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url === "/api/library/card-1/image")).toBe(true));
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/library/upload" || url === "/api/folders")).toBe(false);
  });

  it("says when the results come from another language and when the extra database is busy", async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.startsWith("/api/cards/sets")) return jsonResponse({ data: [] });
      if (url.startsWith("/api/cards/search")) {
        return jsonResponse({ language: "en", busy: true, data: [{ id: "tcgdex:cel25-25:en", game: "pokemon", externalId: "cel25-25", name: "Mew", set: "Celebrations", number: "25", language: "EN", imageUrl: null }] });
      }
      return jsonResponse(structuredClone(state));
    });
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<App />);
    await screen.findAllByText("Test Binder");
    fireEvent.click(container.querySelector(".pocket.empty"));
    fireEvent.click(await screen.findByRole("button", { name: /Cerca online/ }));
    const dialog = await screen.findByRole("dialog", { name: /Cerca una carta per la tasca/ });
    fireEvent.change(within(dialog).getByLabelText("Nome della carta"), { target: { value: "mew 25" } });
    fireEvent.click(within(dialog).getByTitle("Cerca"));
    expect((await within(dialog).findByRole("status")).textContent).toBe(
      "Niente con immagine in Italiano: risultati in Inglese. Il database aggiuntivo per le carte senza immagine ha ricevuto troppe richieste oggi: riprova più tardi o domani."
    );
    expect(fetchMock.mock.calls.some(([url]) => url.includes("lang=it"))).toBe(true);
  });

  it("localizes the loading screen", () => {
    setLanguage("en");
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<App />);
    expect(screen.getByText("Loading…")).toBeTruthy();
    setLanguage("it");
  });

  it("renders in English when English is chosen", async () => {
    setLanguage("en");
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(state)));
    render(<App />);
    expect(await screen.findAllByText("Test Binder")).not.toHaveLength(0);
    expect(screen.getByText("Card library")).toBeTruthy();
    expect(screen.getByText(/Refresh prices/)).toBeTruthy();
    expect(screen.queryByText("Libreria carte")).toBeNull();
  });

  it("starts on the shelf by default and opens a binder from it", async () => {
    localStorage.clear();
    localStorage.setItem("grideko.updateNotice", "false"); localStorage.setItem("grideko.updateCheck", "false");
    localStorage.setItem("grideko.animations", "false");
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(structuredClone(state))));
    const { container } = render(<App />);
    const spine = await screen.findByTitle('Apri "Test Binder"');
    // The shelf fills the window: no sidebars, no starry background.
    expect(within(screen.getByRole("region", { name: "Pokémon" })).getByTitle('Apri "Test Binder"')).toBe(spine);
    expect(screen.getByRole("region", { name: "Yu-Gi-Oh!" })).toBeTruthy();
    expect(container.querySelector(".sidebar")).toBeNull();
    expect(screen.queryByText("Libreria carte")).toBeNull();
    expect(container.querySelector(".antigravity-bg")).toBeNull();
    fireEvent.click(spine);
    expect(container.querySelector(".shelf")).toBeNull();
    expect(container.querySelector(".binder-frame")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Torna allo scaffale" }));
    expect(container.querySelector(".shelf")).toBeTruthy();
  });

  it("explains a duplicate shelf name in the interface language", async () => {
    localStorage.clear();
    localStorage.setItem("grideko.updateNotice", "false"); localStorage.setItem("grideko.updateCheck", "false");
    localStorage.setItem("grideko.animations", "false");
    vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => (
      url === "/api/shelves" && options.method === "POST"
        ? jsonResponse({ error: "A shelf with this name already exists" }, 409)
        : jsonResponse(structuredClone(state))
    )));
    render(<App />);
    await screen.findByTitle('Apri "Test Binder"');
    fireEvent.click(screen.getByRole("button", { name: "Ripiano" }));
    const prompt = await screen.findByRole("dialog");
    fireEvent.change(within(prompt).getByRole("textbox"), { target: { value: "pokémon" } });
    fireEvent.click(within(prompt).getByRole("button", { name: "Conferma" }));
    // Regression: the toast showed the backend's English message in the Italian interface.
    expect(await screen.findByText("Esiste già un ripiano con questo nome.")).toBeTruthy();
  });

  it("remembers the shelf and animation settings", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(structuredClone(state))));
    render(<App />);
    await screen.findAllByText("Test Binder");
    fireEvent.click(screen.getByRole("button", { name: "Impostazioni" }));
    const dialog = screen.getByRole("dialog", { name: "Impostazioni" });
    expect(within(dialog).getByText("Nessun raccoglitore eliminato.")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Scaffale all'avvio" }));
    fireEvent.click(screen.getByRole("switch", { name: "Animazioni" }));
    expect(localStorage.getItem("grideko.shelfOnStart")).toBe("true");
    expect(localStorage.getItem("grideko.animations")).toBe("false");
  });

  it("opens the feedback window from the shelf and from Settings, and keeps pasted images out of the library", async () => {
    localStorage.clear();
    localStorage.setItem("grideko.updateNotice", "false"); localStorage.setItem("grideko.updateCheck", "false");
    localStorage.setItem("grideko.animations", "false");
    const fetchMock = vi.fn(async () => jsonResponse(structuredClone(state)));
    vi.stubGlobal("fetch", fetchMock);
    URL.createObjectURL = vi.fn(() => "blob:shot");
    URL.revokeObjectURL = vi.fn();
    render(<App />);
    await screen.findByTitle('Apri "Test Binder"');
    fireEvent.click(screen.getByRole("button", { name: "Feedback" }));
    const dialog = screen.getByRole("dialog", { name: "Aiutaci a migliorare Grideko" });
    const event = new Event("paste", { bubbles: true, cancelable: true });
    const file = new File(["png"], "shot.png", { type: "image/png" });
    event.clipboardData = { items: [{ type: "image/png", getAsFile: () => file }] };
    window.dispatchEvent(event);
    await within(dialog).findByAltText("Screenshot 1");
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/library/"))).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Chiudi" }));

    fireEvent.click(screen.getByRole("button", { name: "Impostazioni" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Impostazioni" })).getByRole("button", { name: "Aiutaci a migliorare Grideko" }));
    expect(screen.queryByRole("dialog", { name: "Impostazioni" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Aiutaci a migliorare Grideko" })).toBeTruthy();
  });

  it("moves a binder to another shelf from the sidebar menu", async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      if (url === "/api/binders/binder-1/shelf") return jsonResponse({ ...state.binders[0], shelfId: JSON.parse(options.body).shelfId });
      return jsonResponse(structuredClone(state));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    await screen.findAllByText("Test Binder");
    fireEvent.click(screen.getByRole("button", { name: "Azioni Test Binder" }));
    expect(screen.queryByRole("menuitem", { name: 'Sposta in "Pokémon"' })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: 'Sposta in "Yu-Gi-Oh!"' }));
    await vi.waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => url === "/api/binders/binder-1/shelf");
      expect(call[1].method).toBe("PUT");
      expect(JSON.parse(call[1].body)).toEqual({ shelfId: "shelf-2" });
    });
  });
});
