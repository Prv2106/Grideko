import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SearchModal from "./SearchModal.jsx";

const card = {
  id: "tcgdex:base1-58:it",
  game: "pokemon",
  externalId: "base1-58",
  name: "Pikachu",
  set: "Base Set",
  number: "58",
  language: "IT",
  imageUrl: "https://example.com/pikachu.png",
};

function setup(overrides = {}) {
  const props = {
    query: "pikachu",
    game: "pokemon",
    language: "it",
    results: [card],
    loading: false,
    error: "",
    downloadingIds: new Set(),
    addedCardIds: new Set(),
    onQueryChange: vi.fn(),
    onGameChange: vi.fn(),
    onLanguageChange: vi.fn(),
    onSearch: vi.fn(),
    loadSets: vi.fn(async () => ({ data: [{ id: "cel25cc", name: "Celebrations Classic Collection" }, { id: "base1", name: "Set Base" }] })),
    onClose: vi.fn(),
    onAdd: vi.fn(),
    ...overrides,
  };
  render(<SearchModal {...props} />);
  return props;
}

describe("SearchModal", () => {
  it("submits searches and changes language", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.click(screen.getByTitle("Cerca"));
    expect(props.onSearch).toHaveBeenCalledWith({ set: "", number: "" });

    await user.selectOptions(screen.getByTitle("Lingua di ricerca"), "ja");
    expect(props.onLanguageChange).toHaveBeenCalledWith("ja");
  });

  it("switches game and keeps the language only if supported", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.selectOptions(screen.getByTitle("Gioco"), "mtg");
    expect(props.onGameChange).toHaveBeenCalledWith("mtg", "it");
    await user.selectOptions(screen.getByTitle("Gioco"), "yugioh");
    // Yu-Gi-Oh! is English only, so Italian falls back to it.
    expect(props.onGameChange).toHaveBeenLastCalledWith("yugioh", "en");
  });

  it("adds a card on click", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.click(screen.getByAltText("Pikachu"));
    expect(props.onAdd).toHaveBeenCalledWith(card);
  });

  it("does not add cards already in the library", async () => {
    const user = userEvent.setup();
    // Regression: App keys library cards as game:externalId, not by the search result id.
    const props = setup({ addedCardIds: new Set(["pokemon:base1-58:IT"]) });
    expect(screen.getByText("✓ Aggiunta")).toBeTruthy();
    await user.click(screen.getByAltText("Pikachu"));
    expect(props.onAdd).not.toHaveBeenCalled();
  });

  it("shows a card without picture as a placeholder that can still be added, and names the language used", async () => {
    const noPicture = { ...card, id: "tcgdex:cel25-25:en", externalId: "cel25-25", name: "Mew", language: "EN", imageUrl: null };
    const props = setup({ results: [noPicture], notice: "Niente con immagine in Italiano: risultati in Inglese." });
    expect(screen.getByRole("status").textContent).toBe("Niente con immagine in Italiano: risultati in Inglese.");
    const placeholder = screen.getByRole("img", { name: "Mew" });
    expect(placeholder.textContent).toMatch(/Nessuna immagine/);
    await userEvent.setup().click(placeholder);
    expect(props.onAdd).toHaveBeenCalledWith(noPicture);
  });

  it("credits PokéWallet with a link only when its cards are shown", () => {
    setup();
    expect(screen.queryByRole("link", { name: "PokéWallet" })).toBeNull();
    document.body.innerHTML = "";
    setup({ results: [{ ...card, id: "pokewallet:pokewallet:pk_ab12cd:zh-tw", externalId: "pokewallet:pk_ab12cd", source: "pokewallet" }] });
    expect(screen.getByRole("link", { name: "PokéWallet" }).getAttribute("href")).toBe("https://pokewallet.io");
    expect(screen.getByText(/Dati di/)).toBeTruthy();
  });

  it("shows loading and error states", () => {
    setup({ results: [], loading: true, error: "Errore di rete" });
    expect(screen.getByText("Errore di rete")).toBeTruthy();
    expect(screen.getByText(/Ricerca su TCGdex…/)).toBeTruthy();
  });

  it("uses a custom title and action label when filling a pocket", async () => {
    const props = setup({ title: "Cerca una carta per la tasca (pagina 2)", actionLabel: (item) => `Metti ${item.name} nella tasca` });
    expect(screen.getByText("Cerca una carta per la tasca (pagina 2)")).toBeTruthy();
    await userEvent.setup().click(screen.getByTitle("Metti Pikachu nella tasca"));
    expect(props.onAdd).toHaveBeenCalledWith(card);
  });

  it("searches by set name and number", async () => {
    const user = userEvent.setup();
    const props = setup({ query: "" });
    await waitFor(() => expect(screen.getByPlaceholderText("Espansione (2 set)")).toBeTruthy());
    expect(props.loadSets).toHaveBeenCalledWith("pokemon", "it");
    await user.type(screen.getByLabelText("Espansione"), "celebrations classic collection");
    await user.type(screen.getByLabelText("Numero nel set"), "4/102");
    await user.click(screen.getByTitle("Cerca"));
    expect(props.onSearch).toHaveBeenCalledWith({ set: "cel25cc", number: "4/102" });
  });

  it("rejects a set that is not in the list and reports set list failures", async () => {
    const user = userEvent.setup();
    const props = setup({ loadSets: vi.fn(async () => { throw new Error("offline"); }) });
    await waitFor(() => expect(screen.getByText("Elenco set non disponibile: offline")).toBeTruthy());
    await user.type(screen.getByLabelText("Espansione"), "inventato");
    await user.click(screen.getByTitle("Cerca"));
    expect(props.onSearch).not.toHaveBeenCalled();
    expect(screen.getByText(/Set non trovato/)).toBeTruthy();
  });
});
