import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SearchModal from "./SearchModal.jsx";

const card = {
  id: "card-1",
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
    onSearch: vi.fn((event) => event.preventDefault()),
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
    expect(props.onSearch).toHaveBeenCalled();

    await user.selectOptions(screen.getByTitle("Lingua di ricerca"), "ja");
    expect(props.onLanguageChange).toHaveBeenCalledWith("ja");
  });

  it("switches game and keeps the language only if supported", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.selectOptions(screen.getByTitle("Gioco"), "mtg");
    expect(props.onGameChange).toHaveBeenCalledWith("mtg", "it");
    await user.selectOptions(screen.getByTitle("Gioco"), "yugioh");
    expect(props.onGameChange).toHaveBeenLastCalledWith("yugioh", "it");
  });

  it("adds a card on click", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.click(screen.getByAltText("Pikachu"));
    expect(props.onAdd).toHaveBeenCalledWith(card);
  });

  it("does not add cards already in the library", async () => {
    const user = userEvent.setup();
    const props = setup({ addedCardIds: new Set([card.id]) });
    expect(screen.getByText("✓ Aggiunta")).toBeTruthy();
    await user.click(screen.getByAltText("Pikachu"));
    expect(props.onAdd).not.toHaveBeenCalled();
  });

  it("shows loading and error states", () => {
    setup({ results: [], loading: true, error: "Errore di rete" });
    expect(screen.getByText("Errore di rete")).toBeTruthy();
    expect(screen.getByText(/Ricerca in corso/)).toBeTruthy();
  });

  it("switches to link mode for an existing card", async () => {
    const props = setup({ linkingName: "Carta Incollata" });
    expect(screen.getByText('Collega "Carta Incollata" a una carta online')).toBeTruthy();
    await userEvent.setup().click(screen.getByTitle("Collega a Pikachu"));
    expect(props.onAdd).toHaveBeenCalledWith(card);
  });
});
