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
  game: "pokemon",
  externalId: "sv1-1",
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
    onRemoveCard: vi.fn(),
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
  it("opens filled and empty pockets from the keyboard", () => {
    const { onPocketClick } = renderPanel();
    const filled = screen.getByRole("button", { name: "Pikachu" });
    const empty = screen.getAllByRole("button", { name: "Tasca vuota" });
    expect(empty).toHaveLength(3);
    // A native button turns Enter and Space into a click, which bubbles to the pocket handler.
    fireEvent.click(filled);
    fireEvent.click(empty[0]);
    expect(onPocketClick.mock.calls.map(([, index, hasCard]) => [index, hasCard])).toEqual([[0, true], [1, false]]);
  });

  it("moves the foil sheen with the pointer on filled pockets only", () => {
    const { container } = renderPanel();
    const [filled, empty] = container.querySelectorAll(".pocket");
    filled.getBoundingClientRect = () => ({ left: 100, top: 200, width: 200, height: 280 });
    // jsdom has no PointerEvent: a MouseEvent of type "pointermove" carries the coordinates.
    const move = (target, clientX, clientY) => target.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX, clientY }));
    move(screen.getByAltText("Pikachu"), 150, 410);
    expect(filled.style.getPropertyValue("--mx")).toBe("0.250");
    expect(filled.style.getPropertyValue("--my")).toBe("0.750");
    move(empty, 10, 10);
    expect(empty.style.getPropertyValue("--mx")).toBe("");
  });

  it("renders cards, pockets and pricing metadata", () => {
    renderPanel({ pricingActive: true });
    expect(screen.getByAltText("Pikachu")).toBeTruthy();
    expect(screen.getByText("Pagina 1")).toBeTruthy();
    expect(screen.getByText("IT")).toBeTruthy();
    expect(screen.getByText("1,50 €")).toBeTruthy();
    expect(screen.getByAltText("Pikachu").getAttribute("src")).toBe("/thumbs/pikachu.png");
    expect(screen.getByText(/Valore:/)).toBeTruthy();
  });

  it("shows the price badge only on online cards, even without a link", () => {
    const online = { ...card, cardUrl: null };
    const { unmount } = renderPanel({ pricingActive: true, libraryById: new Map([[card.id, online]]) });
    expect(screen.getByText("1,50 €", { selector: ".pocket-price-badge" })).toBeTruthy();
    unmount();
    const local = { id: card.id, name: "Foto", imagePath: card.imagePath };
    const { container } = renderPanel({ pricingActive: true, libraryById: new Map([[card.id, local]]) });
    expect(container.querySelector(".pocket-price-badge")).toBeNull();
  });

  it("opens and removes pockets", () => {
    const { container, onPocketClick, onRemoveCard, props } = renderPanel();
    const pockets = container.querySelectorAll(".pocket");
    fireEvent.click(pockets[1]);
    expect(onPocketClick).toHaveBeenCalledWith(props.page, 1, false);
    fireEvent.click(pockets[0]);
    expect(onPocketClick).toHaveBeenLastCalledWith(props.page, 0, true);

    fireEvent.click(screen.getByText("Rimuovi"));
    expect(onRemoveCard).toHaveBeenCalledWith("page-1", "0");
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
