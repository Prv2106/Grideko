import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import PocketModal from "./PocketModal.jsx";

const binder = {
  id: "binder-1",
  rows: 2,
  cols: 2,
  pages: [{ id: "page-1", pageNumber: 1, slots: {} }],
};

const card = {
  id: "card-1",
  name: "Pikachu",
  imagePath: "/media/pikachu.png",
  language: "IT",
  lowPrice: 1.5,
  cardUrl: "https://example.com/pikachu",
  game: "pokemon",
  externalId: "sv1-1",
};

function setup(pageSlots = {}, pocketCard = card) {
  const props = {
    pocket: { pageId: "page-1", pageNum: 1, slotIdx: 0 },
    binder: { ...binder, pages: [{ ...binder.pages[0], slots: pageSlots }] },
    libraryById: new Map([[card.id, pocketCard]]),
    onClose: vi.fn(),
    onUpdateSlots: vi.fn(),
    onUploadFile: vi.fn(),
    onCardUpdated: vi.fn(),
    onError: vi.fn(),
  };
  const view = render(<PocketModal {...props} />);
  return { ...props, view };
}

describe("PocketModal", () => {
  it("shows an empty pocket", () => {
    setup();
    expect(screen.getByText("Tasca vuota")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Carica immagine" })).toBeTruthy();
  });

  it("renders card details and stored price", () => {
    setup({ 0: card.id });
    expect(screen.getByAltText("Pikachu")).toBeTruthy();
    expect(screen.getByText(/Prezzo salvato: 1,50 €/)).toBeTruthy();
    expect(screen.getByDisplayValue("https://example.com/pikachu")).toBeTruthy();
  });

  it("offers no crop controls, and still shows a crop saved earlier", () => {
    setup({ 0: { cardId: card.id, scale: 1.5, offsetX: 10 } });
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByRole("button", { name: /Ritaglia/ })).toBeNull();
    expect(screen.getByAltText("Pikachu").style.transform).toContain("scale(1.5)");
  });

  it("has no link or price fields for a local photo", () => {
    setup({ 0: card.id }, { id: card.id, name: "Foto", imagePath: card.imagePath });
    expect(screen.queryByText("Link carta")).toBeNull();
    expect(screen.queryByText(/Prezzo/)).toBeNull();
  });
});
