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
};

function setup(pageSlots = {}) {
  const props = {
    pocket: { pageId: "page-1", pageNum: 1, slotIdx: 0 },
    binder: { ...binder, pages: [{ ...binder.pages[0], slots: pageSlots }] },
    libraryById: new Map([[card.id, card]]),
    folders: [],
    onClose: vi.fn(),
    onUpdateSlots: vi.fn(),
    onUploadFile: vi.fn(),
    reloadState: vi.fn(),
    onEditCardDetails: vi.fn(),
    onError: vi.fn(),
  };
  render(<PocketModal {...props} />);
  return props;
}

describe("PocketModal", () => {
  it("shows an empty pocket", () => {
    setup();
    expect(screen.getByText("Tasca vuota")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Carica Immagine" })).toBeTruthy();
  });

  it("renders card details and stored price", () => {
    setup({ 0: card.id });
    expect(screen.getByAltText("Pikachu")).toBeTruthy();
    expect(screen.getByText(/Prezzo attuale salvato: 1.50/)).toBeTruthy();
    expect(screen.getByDisplayValue("https://example.com/pikachu")).toBeTruthy();
  });
});
