import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import PagePanel from "./PagePanel.jsx";

const card = {
  id: "card-1",
  name: "Pikachu",
  imagePath: "/media/pikachu.png",
  language: "IT",
  lowPrice: 1.5,
  cardUrl: "https://example.com/pikachu",
};

const binder = { id: "binder-1", rows: 2, cols: 2 };

function renderPanel(overrides = {}) {
  const callbacks = {
    onUpdateSlots: vi.fn(),
    onUpdateSlotsBatch: vi.fn(),
    onDeletePage: vi.fn(),
    onDragStart: vi.fn(),
    onPocketClick: vi.fn(),
    onPocketDoubleClick: vi.fn(),
  };
  const props = {
    binder,
    page: { id: "page-1", pageNumber: 1, slots: { 0: card.id } },
    libraryById: new Map([[card.id, card]]),
    showDelete: true,
    pricingActive: false,
    ...callbacks,
    ...overrides,
  };
  const view = render(<PagePanel {...props} />);
  return { ...view, ...callbacks, props };
}

describe("PagePanel", () => {
  it("renders cards, pockets and pricing metadata", () => {
    renderPanel({ pricingActive: true });
    expect(screen.getByAltText("Pikachu")).toBeTruthy();
    expect(screen.getByText("Pagina 1")).toBeTruthy();
    expect(screen.getByText("IT")).toBeTruthy();
    expect(screen.getByText("1.50 €")).toBeTruthy();
    expect(screen.getByText(/Valore:/)).toBeTruthy();
  });

  it("opens and removes pockets", () => {
    const { container, onPocketClick, onUpdateSlots } = renderPanel();
    const pockets = container.querySelectorAll(".pocket");
    fireEvent.click(pockets[1]);
    expect(onPocketClick).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByText("Rimuovi"));
    const updater = onUpdateSlots.mock.calls[0][1];
    expect(updater({ 0: card.id })).toEqual({});
  });

  it("opens card details on double click", () => {
    const { onPocketDoubleClick } = renderPanel();
    fireEvent.doubleClick(screen.getByAltText("Pikachu"));
    expect(onPocketDoubleClick).toHaveBeenCalledWith(card);
  });

  it("requests page deletion", () => {
    const { onDeletePage } = renderPanel();
    fireEvent.click(screen.getByTitle("Elimina pagina"));
    expect(onDeletePage).toHaveBeenCalledWith("page-1");
  });

  it("updates slots when a library card is dropped", () => {
    const { container, onUpdateSlots } = renderPanel();
    const emptyPocket = container.querySelector(".pocket.empty");
    fireEvent.drop(emptyPocket, {
      dataTransfer: {
        getData: () => JSON.stringify({ from: "library", cardId: "card-2" }),
      },
    });
    const updater = onUpdateSlots.mock.calls[0][1];
    expect(updater({ 0: card.id })).toEqual({ 0: card.id, 1: "card-2" });
  });
});
